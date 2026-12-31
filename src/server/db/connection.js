import "server-only";
import mongoose from "mongoose";
import { getConfig } from "@/server/env/config";

const cache = (globalThis[Symbol.for("nexora.mongoose")] ??= { pending: null, connection: null });

export async function connectDatabase() {
  const { MONGODB_URI } = getConfig();
  if (cache.connection?.readyState === 1) return cache.connection;
  if (!cache.pending) {
    cache.pending = mongoose
      .connect(MONGODB_URI, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        bufferCommands: false,
        autoIndex: false,
        autoCreate: false,
      })
      .then((instance) => {
        cache.connection = instance.connection;
        return cache.connection;
      })
      .catch(() => {
        throw new Error("Database connection unavailable");
      })
      .finally(() => {
        cache.pending = null;
      });
  }
  return cache.pending;
}

export function getModel(name, schema) {
  return mongoose.models[name] ?? mongoose.model(name, schema);
}
