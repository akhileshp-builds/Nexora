import "server-only";
import { Outbox, ChannelSequence } from "./outbox.model.js";
import { channelName, envelope } from "../contracts.js";

export async function enqueue(session, type, workspaceId, kind, id = workspaceId) {
  if (!session?.inTransaction()) throw new Error("Realtime events require a transaction");
  const scope = { workspaceId: String(workspaceId), kind, id: String(id) };
  const channel = channelName(scope);
  const counter = await ChannelSequence.findOneAndUpdate(
    { _id: channel },
    { $inc: { value: 1 } },
    { session, upsert: true, returnDocument: "after" },
  );
  const now = new Date();
  const event = envelope.parse({
    eventId: crypto.randomUUID(),
    type,
    scope,
    sequence: counter.value,
    timestamp: now.toISOString(),
    payload: {},
  });
  await Outbox.create([{ _id: event.eventId, channel, event, availableAt: now }], { session });
  return event;
}

export async function drain(publish, { limit = 30, budget = 15000 } = {}) {
  const deadline = Date.now() + budget;
  let delivered = 0,
    failed = 0;
  while (delivered + failed < limit && Date.now() < deadline) {
    const lease = crypto.randomUUID();
    const item = await Outbox.findOneAndUpdate(
      { deliveredAt: null, availableAt: { $lte: new Date() } },
      { $set: { lease, availableAt: new Date(Date.now() + 90000) }, $inc: { attempts: 1 } },
      { sort: { availableAt: 1 }, returnDocument: "after" },
    ).lean();
    if (!item) break;
    const claim = { _id: item._id, lease };
    try {
      const event = envelope.parse(item.event);
      if (channelName(event.scope) !== item.channel || event.eventId !== item._id)
        throw new Error("Invalid outbox route");
      await publish(item.channel, event);
      await Outbox.updateOne(claim, { $set: { deliveredAt: new Date() }, $unset: { lease: 1 } });
      delivered++;
    } catch {
      const delay =
        Math.min(900000, 1000 * 2 ** Math.min(item.attempts, 10)) + Math.random() * 1000;
      await Outbox.updateOne(claim, {
        $set: { availableAt: new Date(Date.now() + delay) },
        $unset: { lease: 1 },
      });
      failed++;
    }
  }
  return { delivered, failed };
}
