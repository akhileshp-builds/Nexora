import "server-only";
import mongoose from "mongoose";
import { Workspace, prepare } from "../../workspaces/server/models/workspace.model.js";
import { ApiError } from "../../../server/http/errors.js";
import { Library } from "./library.model.js";
import { catalog, resolve } from "./catalog.repository.js";
import { keyOf } from "../targets.js";
import { search } from "./search.service.js";
import { activity } from "./activity.service.js";
async function retained(workspaceId, session, list = []) {
  const days = (await Workspace.findById(workspaceId).select("policy").session(session))?.policy
    ?.recentDays;
  return days ? list.filter((item) => Date.now() - item.at < days * 86400000) : list;
}
export async function discovery(workspaceId, userId, query) {
  await prepare();
  return mongoose.connection.transaction(
    async (session) => {
      const ctx = await catalog(workspaceId, userId, session);
      if (query.view === "search") return search(ctx, query);
      if (query.view === "activity") return activity(ctx, query.projectId);
      const library = await Library.findOne(ctx.personal).session(session).lean();
      return {
        limit: library?.limit ?? 30,
        items: await resolve(
          ctx,
          (query.view === "starred"
            ? library?.stars
            : await retained(workspaceId, session, library?.recent)) ?? [],
        ),
      };
    },
    { readConcern: { level: "snapshot" } },
  );
}
export async function personalize(workspaceId, userId, c) {
  await prepare();
  const run = () =>
    mongoose.connection.transaction(async (session) => {
      const ctx = await catalog(workspaceId, userId, session);
      if (c.target && !(await resolve(ctx, [c.target])).length) throw new ApiError("NOT_FOUND");
      const library = await Library.findOneAndUpdate(
        ctx.personal,
        { $inc: { revision: 1 } },
        { upsert: true, session, returnDocument: "after" },
      );
      if (c.action === "limit") library.limit = c.limit;
      else {
        const field = c.action === "visit" ? "recent" : "stars";
        const list = library[field].filter((r) => keyOf(r) !== keyOf(c.target));
        if (c.enabled !== false) list.unshift({ ...c.target, at: new Date() });
        if (field === "stars" && list.length > 500) throw new ApiError("TOO_LARGE");
        library[field] = list;
      }
      library.recent = (await retained(workspaceId, session, library.recent)).slice(
        0,
        library.limit,
      );
      await library.save({ session });
      return { limit: library.limit };
    });
  try {
    return await run();
  } catch (e) {
    if (e.code === 11000) return run();
    throw e;
  }
}
