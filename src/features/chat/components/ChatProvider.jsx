"use client";
import { useLatestRead } from "@/features/realtime/client/useLatestRead";
import { useSettings } from "@/features/settings/components/Preferences";
import { createContext, useContext, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BellOff, Pin } from "lucide-react";
import {
  useSubscription,
  usePresenceBus,
  useRecovery,
  useConnectionState,
} from "@/features/realtime/client/RealtimeProvider";
const Context = createContext(null);
export const useChat = () => useContext(Context);
export const states = ["online", "away", "busy", "offline"];
function sortContacts(a, b) {
  return (
    Number(!!b.pinned) - Number(!!a.pinned) ||
    (Date.parse(b.latest?.createdAt) || 0) - (Date.parse(a.latest?.createdAt) || 0) ||
    a.name.localeCompare(b.name)
  );
}
export function ChatProvider({ workspaceId, userId, projects, children }) {
  const url = "/api/v1/workspaces/" + workspaceId + "/chat";
  const bus = usePresenceBus(),
    live = useConnectionState() === "connected";
  const [rows, setRows] = useState([]),
    [error, setError] = useState(""),
    [status, setStatus] = useState("online");
  const begin = useLatestRead();
  const local = useRef({ status: "online", typing: null }),
    last = useRef(0),
    timer = useRef();
  const [signals, setSignals] = useState(new Map());
  const [now, tick] = useState(0);
  const timed = signals.size > 0 || rows.some((r) => r.typingUntil);
  useEffect(() => {
    if (!timed) return;
    function update() {
      const at = Date.now();
      tick(at);
      setSignals((old) => {
        const entries = [...old].filter(([, signal]) => at - signal.at < 30000);
        return entries.length === old.size ? old : new Map(entries);
      });
    }
    const initial = setTimeout(update, 0),
      clock = setInterval(update, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(clock);
    };
  }, [timed]);
  const post = useCallback(
    async (body) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-nexora": "1" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error.message);
      return data.data;
    },
    [url],
  );
  const load = useCallback(async () => {
    const signal = begin();
    try {
      const res = await fetch(url, { cache: "no-store", signal });
      const result = await res.json();
      if (signal.aborted) return;
      if (!res.ok) {
        setRows([]);
        setError(result.error.message);
        return;
      }
      setError("");
      const at = Date.now();
      for (const row of result.data)
        if (!(Date.parse(row.typingUntil) > at)) row.typingUntil = null;
      tick(at);
      setRows(result.data.sort(sortContacts));
      for (const r of result.data) {
        if (r.latest && r.latest.senderId !== userId && r.delivered < r.latest.seq) {
          void post({
            action: "receipt",
            conversationId: r.id,
            seq: r.latest.seq,
            read: false,
          }).catch(() => {});
        }
      }
    } catch {
      if (!signal.aborted) setError("Connection interrupted. Retrying…");
    }
  }, [post, url, userId, begin]);
  useRecovery(load);
  useSubscription("contact.requested", load);
  useSubscription("contact.updated", load);
  useSubscription("message.created", load);
  useSubscription("message.read", load);
  useSubscription("message.updated", load);
  const presenceName = (id) => "nexora:v1:" + workspaceId + ":presence:" + id;
  useSubscription("peer", (event) => {
    if (!event?.clientId) return;
    const key = event.connection + ":" + event.clientId;
    const at = Date.now();
    setSignals((old) => {
      const next = new Map(old);
      for (const [k, s] of next) if (at - s.at > 30000) next.delete(k);
      if (event.action === "leave") next.delete(key);
      else if (states.includes(event.data?.status))
        next.set(key, {
          status: event.data.status,
          typing: event.data.typing === true,
          at,
          clientId: event.clientId,
          channel: event.channel,
        });
      return next;
    });
  });
  const { profile } = useSettings();
  const visible = profile && profile.preferences.presence !== false;
  const showTyping = profile?.preferences.typing !== false;
  const pulse = useCallback(() => {
    if (!visible) return;
    const data = local.current;
    bus?.dispatchEvent(
      new CustomEvent("announce", {
        detail: { status: data.status, typing: showTyping ? data.channel || null : null },
      }),
    );
    void post({
      action: "pulse",
      status: data.status,
      typing: showTyping ? data.typing : null,
    }).catch(() => {});
  }, [bus, post, visible, showTyping]);
  function typing(row, active) {
    if (row.kind) return;
    clearTimeout(timer.current);
    const stop = () => {
      local.current = { status: local.current.status, typing: null };
      pulse();
    };
    if (!active) {
      if (local.current.typing) stop();
      return;
    }
    if (local.current.typing !== row.id || Date.now() - last.current > 2300) {
      last.current = Date.now();
      local.current = {
        status: local.current.status,
        typing: row.id,
        channel: presenceName(row.presenceId),
      };
      pulse();
    }
    timer.current = setTimeout(stop, 3500);
  }
  useEffect(() => {
    const start = setTimeout(load, 0);
    const poll = setInterval(load, live ? 20000 : 4000);
    window.addEventListener("online", load);
    window.addEventListener("focus", load);
    return () => {
      clearTimeout(start);
      clearInterval(poll);
      window.removeEventListener("focus", load);
      window.removeEventListener("online", load);
    };
  }, [load, live]);
  useEffect(() => {
    const initial = setTimeout(pulse, 0),
      beat = setInterval(pulse, 25000);
    window.addEventListener("online", pulse);
    window.addEventListener("focus", pulse);
    return () => {
      clearTimeout(initial);
      clearTimeout(timer.current);
      clearInterval(beat);
      window.removeEventListener("online", pulse);
      window.removeEventListener("focus", pulse);
    };
  }, [pulse]);
  function change(value) {
    setStatus(value);
    local.current.status = value;
    pulse();
  }
  const latest = new Map();
  for (const signal of signals.values()) {
    const key = signal.channel + ":" + signal.clientId;
    if (now - signal.at < 30000 && (!latest.has(key) || latest.get(key).at < signal.at))
      latest.set(key, signal);
  }
  const contacts = rows
    .filter((r) => r.state === "accepted")
    .map((r) => {
      const signal = latest.get(presenceName(r.presenceId) + ":" + r.peerId);
      return {
        ...r,
        status: signal?.status || r.status,
        typing: signal ? signal.typing && now - signal.at < 5000 : Date.parse(r.typingUntil) > now,
      };
    });
  return (
    <Context.Provider
      value={{
        projects,
        rows,
        contacts,
        userId,
        url,
        error,
        load,
        post,
        status,
        change,
        typing,
        live,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function Unread() {
  const { contacts } = useChat();
  const count = contacts.reduce((n, r) => n + (r.muted ? 0 : r.unread), 0);
  return count ? (
    <span className="ml-auto rounded-full bg-accent px-2 text-xs text-primary">{count}</span>
  ) : null;
}
export function Summary({ row }) {
  return (
    <div className="flex min-w-0 items-center gap-2 py-2 text-left">
      <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-accent font-semibold text-primary">
        {row.kind === "project" ? "#" : row.name.slice(0, 1).toUpperCase()}
        <span
          title={row.status}
          className={
            "absolute right-0 bottom-0 size-3 rounded-full border-2 border-card " +
            {
              online: "bg-primary",
              away: "bg-muted-foreground",
              busy: "bg-destructive",
              offline: "bg-border",
            }[row.status]
          }
        />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <strong className="truncate">{row.name}</strong>
          {row.kind && <span className="text-xs text-muted-foreground capitalize">{row.kind}</span>}
          {row.pinned && <Pin size={13} />}
          {row.muted && <BellOff size={13} />}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {row.typing
            ? "Typing…"
            : row.latest?.deletedAt
              ? "Message deleted"
              : row.latest?.body || "Start a conversation"}
        </p>
      </div>
      {row.unread > 0 && (
        <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">
          {row.unread}
        </span>
      )}
    </div>
  );
}
export function Preview({ close }) {
  const { contacts, error } = useChat();
  return (
    <div className="grid min-w-0 gap-1">
      {error && <p role="alert">{error}</p>}
      {!contacts.length && (
        <p className="py-8 text-center text-muted-foreground">No messages yet</p>
      )}
      {contacts.slice(0, 5).map((r) => (
        <Link
          onClick={close}
          key={r.id}
          href={"?view=messages&q=" + r.id}
          className="min-w-0 rounded-lg px-2 hover:bg-muted"
        >
          <Summary row={r} />
        </Link>
      ))}
      <Link
        onClick={close}
        href="?view=messages"
        className="rounded-lg border p-2 text-center font-medium hover:bg-muted"
      >
        Open messages
      </Link>
    </div>
  );
}
