import { it, expect, vi } from "vitest";
import { receiver, openStream } from "@/features/realtime/client/stream";
import { channelName, envelope, eventScopes } from "@/features/realtime/contracts";
const id = "a".repeat(24);
const scope = { workspaceId: id, kind: "project", id };
const channel = channelName(scope);
function message(sequence) {
  return {
    name: "task.updated",
    data: {
      eventId: crypto.randomUUID(),
      type: "task.updated",
      timestamp: new Date().toISOString(),
      scope,
      sequence,
      payload: {},
    },
  };
}
it("requires typed scopes and prevents accidental content disclosure", () => {
  for (const [type, kinds] of Object.entries(eventScopes)) {
    for (const kind of kinds)
      expect(
        envelope.safeParse({ ...message(1).data, type, scope: { ...scope, kind } }).success,
      ).toBe(true);
  }
  expect(envelope.safeParse({ ...message(1).data, type: "message.created" }).success).toBe(false);
  expect(
    envelope.safeParse({ ...message(1).data, payload: { description: "private" } }).success,
  ).toBe(false);
  expect(() => channelName({ ...scope, id: "*" })).toThrow();
});
it("drops forged, duplicate and late messages, repairing sequence gaps", () => {
  const emit = vi.fn(),
    repair = vi.fn(),
    receive = receiver(emit, repair);
  const first = message(1);
  receive(channel + "x", first);
  receive(channel, first);
  receive(channel, first);
  receive(channel, message(3));
  receive(channel, message(2));
  expect(emit.mock.calls.map(([e]) => e.sequence)).toEqual([1, 3]);
  expect(repair).toHaveBeenCalledOnce();
});
it("revalidates on attachment and reconnect, removing lost grants on renewal", async () => {
  let state, auth, listener, attached;
  const connection = { on: (fn) => (state = fn), off: vi.fn(), state: "connected" };
  const sub = {
    on: (fn) => (attached = fn),
    off: vi.fn(),
    subscribe: async (fn) => {
      listener = fn;
    },
    unsubscribe: vi.fn(),
    detach: async () => {},
  };
  const client = { connection, channels: { get: () => sub }, connect: vi.fn(), close: vi.fn() };
  const token = vi
    .fn()
    .mockResolvedValueOnce({ token: "one", channels: [channel] })
    .mockResolvedValue({ token: "two", channels: [] });
  const emit = vi.fn(),
    recover = vi.fn();
  const stop = openStream({
    create: (opts) => {
      auth = opts.authCallback;
      return client;
    },
    token,
    emit,
    recover,
    status: vi.fn(),
  });
  await auth({}, vi.fn());
  state({ current: "connected" });
  attached({ current: "attached", resumed: false });
  listener(message(1));
  state({ current: "disconnected" });
  recover.mockClear();
  state({ current: "connected" });
  expect(recover).toHaveBeenCalledOnce();
  await auth({}, vi.fn());
  expect(sub.unsubscribe).toHaveBeenCalledOnce();
  listener(message(2));
  expect(emit).toHaveBeenCalledOnce();
  stop();
  expect(client.close).toHaveBeenCalledOnce();
});
