import mongoose from "mongoose";
import { it, expect, vi } from "vitest";
import { connectDatabase, getModel } from "@/server/db/connection";
it("retries rejected connections, shares in-flight work and reuses the pool", async () => {
  vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
  const connection = { readyState: 1 };
  const connect = vi
    .spyOn(mongoose, "connect")
    .mockRejectedValueOnce(new Error("sensitive"))
    .mockResolvedValue({ connection });
  await expect(connectDatabase()).rejects.toThrow(/^Database connection unavailable$/);
  expect(await Promise.all([connectDatabase(), connectDatabase()])).toEqual([
    connection,
    connection,
  ]);
  expect(await connectDatabase()).toBe(connection);
  expect(connect).toHaveBeenCalledTimes(2);
});
it("reuses a compiled Mongoose model", () => {
  const model = getModel("Fixture", new mongoose.Schema({ name: String }));
  expect(getModel("Fixture", new mongoose.Schema({ name: String }))).toBe(model);
  mongoose.deleteModel("Fixture");
});
