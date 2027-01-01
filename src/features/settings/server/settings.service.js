import "server-only";
import { randomInt } from "node:crypto";
import mongoose from "mongoose";
import sharp from "sharp";
import argon2 from "argon2";
import { User } from "../../identity/server/models/user.model.js";
import { limit, protect, revoke } from "../../identity/server/services/account.service.js";
import { Workspace, AuditLog } from "../../workspaces/server/models/workspace.model.js";
import { requireMembership } from "../../workspaces/server/services/workspace.service.js";
import { ApiError } from "../../../server/http/errors.js";
import { sendLink } from "../../../server/integrations/mail.js";
import { hash, accountScope, administrator } from "./settings.repository.js";

async function thumbnail(uri) {
  if (!uri) return "";
  const bytes = Buffer.from(uri.split(",")[1], "base64");
  try {
    const pipeline = sharp(bytes, { limitInputPixels: 512 * 512 });
    if (!["jpeg", "webp"].includes((await pipeline.metadata()).format)) throw Error();
    return (
      "data:image/webp;base64," +
      (await pipeline.resize(160, 160).webp({ quality: 85 }).toBuffer()).toString("base64")
    );
  } catch {
    throw new ApiError("VALIDATION_FAILED");
  }
}
function check(ok, code = "CONFLICT") {
  if (!ok) throw new ApiError(code);
}
export async function change(token, c) {
  const userId = token.sub;
  const scope = accountScope(token);
  const { action, version } = c;
  if (action === "logout") {
    await revoke(token, c.all);
    return;
  }
  check(
    await limit(
      "settings:" + action + userId,
      ["password", "email", "confirm"].includes(action) ? 5 : 60,
    ),
    "RATE_LIMITED",
  );
  if (action === "workspace") {
    const { workspaceId, name, policy } = c;
    const logo = await thumbnail(c.logo);
    return mongoose.connection.transaction(async (session) => {
      const member = await requireMembership(workspaceId, userId, "rename", session);
      check(administrator(member), "FORBIDDEN");
      check(
        (
          await Workspace.updateOne(
            { _id: workspaceId, revision: version },
            { $set: { name, logo, policy }, $inc: { revision: 1 } },
            { session },
          )
        ).matchedCount,
      );
      await AuditLog.create(
        [{ workspaceId, actorId: userId, targetId: workspaceId, event: "settings" }],
        { session },
      );
    });
  }
  async function save(filter, update, code) {
    check((await User.updateOne({ ...scope, ...filter }, update)).matchedCount, code);
  }
  if (action === "appearance")
    return save(
      {},
      {
        $set: Object.fromEntries(
          Object.entries(c.preferences).map(([k, v]) => ["preferences." + k, v]),
        ),
        $inc: { settingsVersion: 1 },
      },
    );
  if (action === "profile") {
    const { displayName, department, designation, preferences } = c;
    return save(
      version
        ? { settingsVersion: version }
        : { $or: [{ settingsVersion: 0 }, { settingsVersion: { $exists: false } }] },
      {
        $set: {
          displayName,
          department,
          designation,
          preferences,
          image: await thumbnail(c.image),
        },
        $inc: { settingsVersion: 1 },
      },
    );
  }
  const u = await User.findOne(scope).select("sessions passwordHash pendingEmail emailKey");
  check(u, "UNAUTHENTICATED");
  if (action === "revoke") {
    const other = u.sessions.find(
      (s) => hash(s.hash) === c.sessionId && s.hash !== hash(token.sid),
    );
    check(other, "INVALID_REQUEST");
    return save({}, { $pull: { sessions: { hash: other.hash } } });
  }
  const clear = {
    pendingEmail: 1,
    emailDigest: 1,
    emailExpiry: 1,
    digest: 1,
    expiresAt: 1,
    purpose: 1,
  };
  if (action === "confirm") {
    check(u.pendingEmail, "INVALID_LINK");
    try {
      await save(
        {
          emailDigest: hash(token.sid + ":" + c.code),
          pendingEmail: u.pendingEmail,
          emailExpiry: { $gt: new Date() },
        },
        { $set: { emailKey: u.pendingEmail, verifiedAt: new Date(), sessions: [] }, $unset: clear },
        "INVALID_LINK",
      );
    } catch (e) {
      if (e.code === 11000) throw new ApiError("INVALID_LINK");
      throw e;
    }
    return;
  }
  check(await argon2.verify(u.passwordHash, c.currentPassword), "FORBIDDEN");
  const match = { passwordHash: u.passwordHash, emailKey: u.emailKey };
  if (action === "password") {
    check(c.password !== c.currentPassword, "INVALID_REQUEST");
    return save(match, {
      $set: { passwordHash: await protect(c.password), sessions: [] },
      $unset: clear,
    });
  }
  check(c.email !== u.emailKey, "INVALID_REQUEST");
  const code = String(randomInt(10000000, 100000000));
  await save(match, {
    $set: {
      emailDigest: hash(token.sid + ":" + code),
      pendingEmail: c.email,
      emailExpiry: new Date(Date.now() + 600000),
    },
  });
  try {
    await sendLink(c.email, "change", code);
  } catch {
    throw new ApiError("UNAVAILABLE");
  }
}
