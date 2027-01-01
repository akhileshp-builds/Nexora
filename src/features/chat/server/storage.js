import "server-only";
import { AwsClient } from "aws4fetch";
import { createHash } from "node:crypto";
import { ApiError } from "../../../server/http/errors.js";
export const limitBytes = 4 * 1024 * 1024;
export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
function ensure(ok, code = "INVALID_REQUEST") {
  if (!ok) throw new ApiError(code);
}
export async function bounded(source) {
  ensure(source.body);
  ensure(Number(source.headers.get("content-length")) <= limitBytes, "TOO_LARGE");
  let size = 0;
  const reader = source.body.getReader(),
    parts = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limitBytes) {
        await reader.cancel();
        throw new ApiError("TOO_LARGE");
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  ensure(size > 0);
  return Buffer.concat(parts);
}
export function inspect(bytes, name, mime, purpose) {
  ensure(bytes.length > 0 && bytes.length <= limitBytes);
  const ext = name.split(".").at(-1).toLowerCase();
  const types = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    pdf: "application/pdf",
    txt: "text/plain",
  };
  ensure(Object.hasOwn(types, ext) && types[ext] === mime);
  if (purpose === "image") ensure(mime.startsWith("image/") && bytes.length <= 1024 * 1024);
  if (mime === "image/png") ensure(bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a");
  if (mime === "image/jpeg") ensure(bytes.subarray(0, 3).toString("hex") === "ffd8ff");
  if (mime === "application/pdf") ensure(bytes.subarray(0, 5).toString() === "%PDF-");
  if (mime === "text/plain") {
    ensure(!bytes.includes(0));
    try {
      new TextDecoder("utf8", { fatal: true }).decode(bytes);
    } catch {
      throw new ApiError("INVALID_REQUEST");
    }
  }
  const stem = name
    .split(/[\\/]/)
    .at(-1)
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9_-]+/gi, "_")
    .slice(0, 80);
  return (stem || "attachment") + "." + ext;
}
export async function storage(key, bytes) {
  const {
    R2_ACCOUNT_ID: account,
    R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;
  ensure(
    /^[a-f0-9]{32}$/.test(account || "") &&
      /^[a-z0-9-]{3,63}$/.test(bucket || "") &&
      accessKeyId &&
      secretAccessKey,
    "UNAVAILABLE",
  );
  ensure(/^chat\/[a-f0-9]{24}\/[a-f0-9-]{36}$/.test(key));
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region: "auto",
    service: "s3",
    retries: 1,
  });
  const response = await client.fetch(
    "https://" + account + ".r2.cloudflarestorage.com/" + bucket + "/" + key,
    {
      method: bytes ? "PUT" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      ...(bytes
        ? {
            headers: { "Content-Type": "application/octet-stream", "If-None-Match": "*" },
            body: bytes,
          }
        : {}),
    },
  );
  ensure(response.ok, "UNAVAILABLE");
  if (!bytes) return bounded(response);
}
export async function verified(file, read = storage) {
  const bytes = await read(file.key);
  ensure(bytes.length === file.size && digest(bytes) === file.digest, "UNAVAILABLE");
  return bytes;
}
