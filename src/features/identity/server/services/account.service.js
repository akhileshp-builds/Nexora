import "server-only";
import { randomBytes, createHash } from "node:crypto";
import mongoose from "mongoose";
import argon2 from "argon2";
import { User, Limit, ensureIndexes } from "../models/user.model.js";
import { Invitation } from "../../../workspaces/server/models/workspace.model.js";
import { email } from "../../schemas/auth.schema.js";
import { sendLink } from "../../../../server/integrations/mail.js";
const minute = 60000;
const hash = (value) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
export const protect = (password) =>
  argon2.hash(password, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
let dummy;
export async function limit(key, max, minutes = 15) {
  const duration = minutes * minute;
  const window = Math.floor(Date.now() / duration);
  const _id = hash(key + ":" + window);
  const record = await Limit.findOneAndUpdate(
    { _id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 1) * duration) } },
    { upsert: true, returnDocument: "after" },
  );
  return record.count <= max;
}
function issue(purpose) {
  const token = secret();
  const minutes = { verify: 1440, invite: 10080, reset: 30 }[purpose];
  return {
    token,
    fields: { purpose, digest: hash(token), expiresAt: new Date(Date.now() + minutes * minute) },
  };
}
const consume = {
  pendingEmail: 1,
  emailDigest: 1,
  emailExpiry: 1,
  purpose: 1,
  digest: 1,
  expiresAt: 1,
};
export async function invite(address, owner) {
  const emailKey = email.parse(address);
  await ensureIndexes();
  const { token, fields } = issue("invite");
  const role = owner ? "member" : "owner";
  const workspaceId = owner?.workspaceId ?? new mongoose.Types.ObjectId();
  let user;
  try {
    user = await User.findOneAndUpdate(
      { emailKey, role, status: "invited", ...(owner ? { workspaceId } : {}) },
      { $set: fields, $setOnInsert: { workspaceId, status: "invited", role, emailKey } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
  await sendLink(user.emailKey, "invite", token);
  return true;
}
export async function signup({ email, displayName, password, token }) {
  const query = {
    emailKey: email,
    status: "invited",
    purpose: "invite",
    digest: hash(token),
    expiresAt: { $gt: new Date() },
  };
  if (!(await User.exists(query))) {
    const invitation = await Invitation.exists({
      emailKey: email,
      status: "pending",
      digest: hash(token),
      expiresAt: { $gt: new Date() },
    });
    if (!invitation) return false;
    const verification = issue("verify");
    try {
      await User.create({
        emailKey: email,
        displayName,
        passwordHash: await protect(password),
        status: "pending",
        ...verification.fields,
      });
    } catch (error) {
      if (error.code === 11000) return false;
      throw error;
    }
    await sendLink(email, "verify", verification.token);
    return true;
  }
  const passwordHash = await protect(password);
  const verification = issue("verify");
  const user = await User.findOneAndUpdate(
    { ...query, expiresAt: { $gt: new Date() } },
    { $set: { displayName, passwordHash, status: "pending", ...verification.fields } },
  );
  if (!user) return false;
  await sendLink(email, "verify", verification.token);
  return true;
}
export async function requestLink(emailKey, purpose) {
  const { fields, token } = issue(purpose);
  const user = await User.findOneAndUpdate(
    { emailKey, status: purpose === "reset" ? "active" : "pending" },
    { $set: fields },
  );
  if (user) await sendLink(emailKey, purpose, token);
}
export async function redeem({ token, password }, purpose) {
  const query = {
    digest: hash(token),
    purpose,
    status: purpose === "verify" ? "pending" : "active",
    expiresAt: { $gt: new Date() },
  };
  if (!(await User.exists(query))) return false;
  const changes =
    purpose === "verify"
      ? { verifiedAt: new Date(), status: "active" }
      : { passwordHash: await protect(password), sessions: [] };
  return !!(await User.findOneAndUpdate(
    { ...query, expiresAt: { $gt: new Date() } },
    { $set: changes, $unset: consume },
  ));
}
export async function login(input) {
  const parsed = email.safeParse(input?.email);
  if (!parsed.success || typeof input.password !== "string" || input.password.length > 128)
    return null;
  if (!(await limit("login:" + parsed.data, 5))) return null;
  const user = await User.findOne({ emailKey: parsed.data });
  dummy ??= protect(secret());
  const fallback = await dummy;
  const valid = await argon2.verify(user?.passwordHash ?? fallback, input.password);
  if (!valid || user?.status !== "active" || !user.verifiedAt) return null;
  const sid = secret();
  const expiresAt = new Date(Date.now() + minute * 60 * (input.remember === "true" ? 24 * 30 : 12));
  const result = await User.updateOne(
    { _id: user._id, emailKey: user.emailKey, status: "active", passwordHash: user.passwordHash },
    {
      $push: {
        sessions: {
          $each: [
            {
              hash: hash(sid),
              expiresAt,
              lastSeenAt: new Date(),
              remember: input.remember === "true",
            },
          ],
          $slice: -20,
        },
      },
    },
  );
  return result.modifiedCount ? { id: user.id, sid } : null;
}
export async function current(token) {
  if (!token?.sub || !token.sid) return null;
  const now = new Date();
  return User.findOneAndUpdate(
    {
      _id: token.sub,
      status: "active",
      verifiedAt: { $ne: null },
      sessions: {
        $elemMatch: {
          hash: hash(token.sid),
          expiresAt: { $gt: now },
          $or: [{ remember: true }, { lastSeenAt: { $gt: new Date(Date.now() - 30 * minute) } }],
        },
      },
    },
    { $set: { "sessions.$.lastSeenAt": now } },
    { timestamps: false },
  ).select("emailKey displayName role workspaceId");
}
export async function revoke(token, all = false) {
  if (!token?.sid) return;
  await User.updateOne(
    { _id: token.sub, "sessions.hash": hash(token.sid) },
    all ? { $set: { sessions: [] } } : { $pull: { sessions: { hash: hash(token.sid) } } },
  );
}
export async function changeStatus(owner, emailKey, activate) {
  if (owner.role !== "owner") return false;
  const status = activate ? "active" : "disabled";
  return !!(await User.findOneAndUpdate(
    {
      workspaceId: owner.workspaceId,
      emailKey,
      role: "member",
      verifiedAt: { $ne: null },
      status: activate ? "disabled" : "active",
    },
    { $set: { status, sessions: [] }, $unset: consume },
  ));
}
