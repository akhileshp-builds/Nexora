import "server-only";
import { createHash } from "node:crypto";
import { User } from "../../identity/server/models/user.model.js";
import { Workspace, Membership } from "../../workspaces/server/models/workspace.model.js";
import { WorkSession } from "../../time/server/work-session.model.js";
import { requireMembership } from "../../workspaces/server/services/workspace.service.js";
import { ApiError } from "../../../server/http/errors.js";
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const accountScope = (token) => ({
  _id: token.sub,
  status: "active",
  "sessions.hash": hash(token.sid),
});
export const administrator = (m) =>
  ["admin", "owner"].includes(m.role) &&
  ["rename", "edit", "invite"].every((key) => m.permissions.includes(key));
export async function settings(token, workspaceId) {
  const userId = token.sub;
  const u = await User.findOne(accountScope(token))
    .select(
      "displayName emailKey image designation department settingsVersion preferences sessions",
    )
    .lean();
  if (!u) throw new ApiError("UNAUTHENTICATED");
  const {
    displayName,
    emailKey,
    image = "",
    designation = "",
    department = "",
    preferences = {},
    settingsVersion = 0,
  } = u;
  const active = await Membership.distinct("workspaceId", { userId, status: "active" });
  const open = await WorkSession.find({ userId, open: true, workspaceId: { $in: active } })
    .select("workspaceId state version checkInAt")
    .lean();
  if (open.length) {
    const spaces = await Workspace.find({ _id: { $in: open.map((s) => s.workspaceId) } }).select(
      "name",
    );
    for (const row of open)
      row.workspaceName = spaces.find((w) => w._id.equals(row.workspaceId))?.name;
  }
  const sessions = u.sessions
    .filter((s) => s.expiresAt > Date.now() && (s.remember || Date.now() - s.lastSeenAt < 1800000))
    .map((s) => ({
      id: hash(s.hash),
      current: s.hash === hash(token.sid),
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
      remember: s.remember,
    }));
  const data = {
    userId,
    profile: { displayName, designation, department, image, preferences, version: settingsVersion },
    email: emailKey,
    sessions,
    open,
  };
  if (workspaceId) {
    const member = await requireMembership(workspaceId, userId);
    const w = await Workspace.findById(workspaceId).lean();
    data.brand = { name: w.name, logo: w.logo || "" };
    data.defaults = {
      priority: w.policy?.priority || "normal",
      visibility: w.policy?.visibility || "private",
    };
    if (administrator(member))
      data.workspace = {
        ...data.brand,
        version: w.revision,
        policy: {
          ...data.defaults,
          inviteDays: 7,
          reminderHours: 12,
          recentDays: 365,
          disabled: [],
          ...w.policy,
        },
      };
  }
  return data;
}
