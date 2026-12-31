import { vi, it, expect } from "vitest";
import { openStream } from "@/features/realtime/client/stream";
it("shares typing only on its accepted presence channel and drops revoked updates", async () => {
  const bus = new EventTarget();
  const names = ["one", "two"].map((key) => "nexora:v1:workspace:presence:" + key);
  const listeners = [];
  const channels = names.map((_, i) => ({
    presence: {
      update: vi.fn().mockResolvedValue(),
      subscribe: async (fn) => {
        listeners[i] = fn;
      },
      unsubscribe: vi.fn(),
    },
    detach: async () => {},
  }));
  let auth;
  const peer = vi.fn();
  bus.addEventListener("peer", peer);
  const token = vi
    .fn()
    .mockResolvedValueOnce({ token: "one", channels: names })
    .mockResolvedValue({ token: "two", channels: [] });
  const stop = openStream({
    bus,
    create: (options) => {
      auth = options.authCallback;
      return {
        connection: { on: vi.fn(), off: vi.fn(), state: "connected" },
        channels: { get: (name) => channels[names.indexOf(name)] },
        connect: vi.fn(),
        close: vi.fn(),
      };
    },
    token,
    emit: vi.fn(),
    recover: vi.fn(),
    status: vi.fn(),
  });
  await auth({}, vi.fn());
  bus.dispatchEvent(new CustomEvent("announce", { detail: { typing: names[0], status: "busy" } }));
  expect(channels[0].presence.update).toHaveBeenCalledWith({ typing: true, status: "busy" });
  expect(channels[1].presence.update).toHaveBeenCalledWith({ typing: false, status: "busy" });
  listeners[0]({ clientId: "peer", data: { typing: true } });
  expect(peer).toHaveBeenCalledOnce();
  await auth({}, vi.fn());
  listeners[0]({ clientId: "peer", data: { typing: true } });
  expect(peer).toHaveBeenCalledOnce();
  expect(channels[0].presence.unsubscribe).toHaveBeenCalledOnce();
  stop();
});
