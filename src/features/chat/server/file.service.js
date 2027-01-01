import "server-only";
import { prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership } from "../../projects/server/project.service.js";
import { ApiError } from "../../../server/http/errors.js";
import { authorized, baseline } from "./chat.service.js";
import { ChatFile, Message } from "./chat.model.js";
import { inspect, storage, digest, verified, bounded } from "./storage.js";

export async function upload(
  workspaceId,
  userId,
  { conversationId, name, purpose },
  request,
  put = storage,
) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const row = await authorized(actor, conversationId, null);
  const me = row.people.find((p) => String(p.userId) === userId);
  if (
    (row.kind === "project" && (me.role === "viewer" || actor.role === "viewer")) ||
    (purpose === "image" && (row.kind !== "group" || !["admin", "owner"].includes(me.role)))
  )
    throw new ApiError("FORBIDDEN");
  const mime = request.headers.get("content-type")?.split(";")[0];
  const bytes = await bounded(request);
  const safe = inspect(bytes, name, mime, purpose);
  const key = "chat/" + workspaceId + "/" + crypto.randomUUID();
  await put(key, bytes);
  const file = await ChatFile.create({
    workspaceId,
    conversationId,
    key,
    uploader: userId,
    name: safe,
    size: bytes.length,
    mime,
    purpose,
    digest: digest(bytes),
  });
  return { id: file.id, name: safe, status: file.status };
}
export async function download(workspaceId, userId, fileId, read = storage) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const file = await ChatFile.findOne({ _id: fileId, workspaceId, status: "clean" });
  if (!file) throw new ApiError("NOT_FOUND");
  const row = await authorized(actor, file.conversationId, null);
  const image = file.purpose === "image";
  if (
    image
      ? String(row.image) !== file.id
      : !(
          file.seq > baseline(row, userId) &&
          (await Message.exists({
            workspaceId,
            conversationId: row._id,
            seq: file.seq,
            attachment: file._id,
            deletedAt: null,
          }))
        )
  )
    throw new ApiError("NOT_FOUND");
  const bytes = await verified(file, read);
  return new Response(bytes, {
    headers: {
      "Content-Type": image ? file.mime : "application/octet-stream",
      "Content-Disposition": (image ? "inline" : "attachment") + '; filename="' + file.name + '"',
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": "private, no-store",
    },
  });
}
