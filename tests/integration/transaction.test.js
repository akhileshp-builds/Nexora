import mongoose from "mongoose";
import { it, expect } from "vitest";
import { connectDatabase } from "@/server/db/connection";

// Explicit opt-in only. Use a pre-existing disposable fixture collection.
it.skipIf(!process.env.NEXORA_TEST_MONGODB_URI)(
  "reads a replica-set snapshot",
  async () => {
    const uri = process.env.NEXORA_TEST_MONGODB_URI;
    if (!/^mongodb(?:\+srv)?:\/\/[^/]+\/nexora_test(?:\?|$)/.test(uri))
      throw new Error("Expected nexora_test");
    process.env.MONGODB_URI = uri;
    process.env.APP_ORIGIN = "http://localhost:3000";
    try {
      const connection = await connectDatabase();
      const session = await connection.startSession();
      try {
        session.startTransaction({ readConcern: { level: "snapshot" } });
        await connection.db.collection("fixtures").findOne({}, { session, projection: { _id: 1 } });
        expect(session.inTransaction()).toBe(true);
        await session.abortTransaction();
      } finally {
        await session.endSession();
      }
    } catch {
      throw new Error("Transaction fixture unavailable");
    } finally {
      await mongoose.disconnect();
    }
  },
  15000,
);
