import { channelName, envelope } from "../contracts";
export function receiver(emit, recover) {
  const seen = new Set(),
    latest = new Map();
  return (channel, message) => {
    const parsed = envelope.safeParse(message.data);
    if (!parsed.success) return;
    const event = parsed.data;
    if (
      event.type !== message.name ||
      channelName(event.scope) !== channel ||
      seen.has(event.eventId)
    )
      return;
    seen.add(event.eventId);
    if (seen.size > 2048) seen.delete(seen.values().next().value);
    const previous = latest.get(channel) || 0;
    if (event.sequence <= previous) return;
    if (event.sequence > previous + 1) recover();
    latest.set(channel, event.sequence);
    emit(event);
  };
}

// Ably owns transport retries. MongoDB snapshots repair gaps, including the
// interval between the initial server render and channel attachment.
export function openStream({ create, token, emit, recover, status, bus }) {
  let closed = false,
    channels = [],
    retry,
    renew,
    client;
  const subscriptions = new Map();
  let local;
  function announce({ detail }) {
    const previous = local;
    local = detail;
    for (const [name, sub] of subscriptions) {
      if (
        sub.update &&
        (previous?.status !== detail.status || previous?.typing === name || detail.typing === name)
      )
        sub.update(detail);
    }
  }
  bus?.addEventListener("announce", announce);
  function repair() {
    if (closed) return;
    recover();
    clearTimeout(retry);
    retry = setTimeout(() => {
      if (closed) return;
      if (["failed", "closed"].includes(client.connection.state)) {
        dispose();
        start();
      } else {
        for (const { channel } of subscriptions.values())
          if (["failed", "detached", "suspended"].includes(channel.state))
            channel.attach().catch(repair);
        if (client.connection.state !== "connected") repair();
      }
    }, 15000);
  }
  function received(event) {
    emit(event);
    if (
      event.type === "contact.updated" ||
      (event.type === "project.updated" && event.scope.kind !== "project")
    ) {
      clearTimeout(renew);
      renew = setTimeout(() => client.auth.authorize().catch(repair), 500);
    }
  }
  const receive = receiver(received, recover);
  function sync() {
    if (closed) return;
    for (const [name, sub] of subscriptions) {
      if (!channels.includes(name)) {
        sub.stop();
        subscriptions.delete(name);
      }
    }
    for (const name of channels) {
      if (subscriptions.has(name)) continue;
      const channel = client.channels.get(name);
      if (name.includes(":presence:")) {
        const listener = (member) => {
          if (!closed && channels.includes(name))
            bus?.dispatchEvent(
              new CustomEvent("peer", {
                detail: {
                  channel: name,
                  event: {
                    clientId: member.clientId,
                    connection: member.connectionId,
                    channel: name,
                    action: member.action,
                    data: member.data,
                  },
                },
              }),
            );
        };
        channel.presence.subscribe(listener).catch(repair);
        const update = (detail) => {
          const { typing, status } = detail;
          channel.presence.update({ status, typing: typing === name }).catch(repair);
        };
        subscriptions.set(name, {
          channel,
          update,
          stop() {
            channel.presence.unsubscribe(listener);
            if (!closed) channel.detach().catch(() => {});
          },
        });
        if (local) update(local);
        continue;
      }
      const listener = (message) => {
        if (!closed && channels.includes(name)) receive(name, message);
      };
      const onState = (change) => {
        if (change.current === "attached" || change.resumed === false) recover();
        if (["failed", "suspended", "detached"].includes(change.current)) repair();
      };
      channel.on(onState);
      channel.subscribe(listener).catch(repair);
      subscriptions.set(name, {
        channel,
        stop() {
          channel.off(onState);
          channel.unsubscribe(listener);
          if (!closed) channel.detach().catch(() => {});
        },
      });
    }
  }
  function changed(change) {
    if (closed) return;
    status(change.current);
    if (change.current === "connected") {
      sync();
      recover();
    } else if (["disconnected", "suspended", "failed", "closed"].includes(change.current)) repair();
  }
  function start() {
    const instance = create({
      autoConnect: false,
      logLevel: 0,
      authCallback: async (_, callback) => {
        try {
          const result = await token();
          if (closed || instance !== client) return;
          channels = result.channels;
          callback(null, result.token);
          if (instance.connection.state === "connected") sync();
        } catch {
          if (closed || instance !== client) return;
          channels = [];
          sync();
          callback("Realtime authorization unavailable", null);
          repair();
        }
      },
    });
    client = instance;
    client.connection.on(changed);
    client.connect();
  }
  function dispose() {
    clearTimeout(retry);
    clearTimeout(renew);
    client.connection.off(changed);
    for (const sub of subscriptions.values()) sub.stop();
    subscriptions.clear();
    client.close();
  }
  start();
  return () => {
    bus?.removeEventListener("announce", announce);
    closed = true;
    dispose();
  };
}
