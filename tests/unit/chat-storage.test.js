import { afterEach, it, vi, expect } from "vitest";
import { bounded, inspect, limitBytes, storage } from "@/features/chat/server/storage";
afterEach(() => vi.unstubAllGlobals());
it("signs private R2 reads and writes on the server without exposing credentials in URLs", async () => {
  const account = "a".repeat(32);
  vi.stubEnv("R2_ACCOUNT_ID", account);
  vi.stubEnv("R2_BUCKET", "test-private");
  vi.stubEnv("R2_ACCESS_KEY_ID", "fixture-id");
  vi.stubEnv("R2_SECRET_ACCESS_KEY", "fixture-secret");
  const key = "chat/" + "b".repeat(24) + "/" + crypto.randomUUID();
  const bytes = Buffer.from("private");
  const requests = [];
  vi.stubGlobal("fetch", async (request) => {
    requests.push(request);
    return new Response(bytes);
  });
  await storage(key, bytes);
  expect(await storage(key)).toEqual(bytes);
  expect(requests.map((r) => r.method)).toEqual(["PUT", "GET"]);
  for (const request of requests) {
    expect(request.url).toBe(
      "https://" + account + ".r2.cloudflarestorage.com/test-private/" + key,
    );
    expect(request.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(request.redirect).toBe("error");
  }
  expect(requests[0].headers.get("if-none-match")).toBe("*");
  await expect(storage("../private")).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  expect(requests).toHaveLength(2);
});
it("limits streamed bytes regardless of declared size and rejects active or disguised formats", async () => {
  await expect(
    bounded(new Response(new Uint8Array(limitBytes + 1), { headers: { "content-length": "10" } })),
  ).rejects.toMatchObject({ code: "TOO_LARGE" });
  expect(() => inspect(Buffer.from("<svg/>"), "photo.svg", "image/svg+xml", "image")).toThrow();
  expect(() =>
    inspect(Buffer.from("%PDF-document"), "photo.pdf", "application/pdf", "image"),
  ).toThrow();
  expect(() => inspect(Buffer.from("text\0"), "sample.txt", "text/plain", "attachment")).toThrow();
});
