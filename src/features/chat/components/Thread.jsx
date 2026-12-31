"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { ArrowLeft, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRecovery, useSubscription } from "@/features/realtime/client/RealtimeProvider";
import { useChat } from "./ChatProvider";
const emojis = ["👍", "❤️", "😂", "🎉", "👀"];
export default function Thread({ row, back }) {
  const { now, post, url, userId, load, typing, live } = useChat();
  const [items, setItems] = useState([]),
    [before, cursor] = useState(null),
    [peer, setPeer] = useState({});
  const [draft, write] = useState(""),
    [search, filter] = useState(""),
    [pending, queue] = useState([]),
    [error, report] = useState(""),
    [edit, setEdit] = useState(null),
    [reply, setReply] = useState(null);
  const list = useRef(),
    serial = useRef(0),
    stick = useRef(true),
    composer = useRef(),
    ack = useRef(0);
  const id = row.id;
  const newest = useRef(0);
  const refresh = useCallback(
    async (older = null) => {
      const n = ++serial.current;
      const params = new URLSearchParams({ conversationId: id, search });
      if (older) params.set("before", older);
      try {
        const res = await fetch(url + "?" + params, { cache: "no-store" });
        const result = await res.json();
        if (n !== serial.current) return;
        if (!res.ok) {
          setItems([]);
          report(result.error.message);
          return;
        }
        const data = result.data;
        report((previous) => (previous.startsWith("Connection interrupted") ? "" : previous));
        setPeer(data.peer);
        const gap = !older && newest.current && data.items[0]?.seq > newest.current + 1;
        if (!older) newest.current = data.items.at(-1)?.seq || 0;
        setItems((old) => {
          if (gap) return data.items;
          if (older) return [...data.items, ...old.filter((m) => m.seq >= older)];
          const first = data.items[0]?.seq;
          return [...old.filter((m) => m.seq < first && data.before), ...data.items];
        });
        cursor((old) =>
          older || gap || !old || !data.before ? data.before : Math.min(old, data.before),
        );
        queue((old) =>
          old.filter(
            (p) => !data.items.some((m) => m.senderId === userId && m.clientId === p.clientId),
          ),
        );
      } catch {
        report("Connection interrupted. Reconnecting…");
      }
    },
    [url, id, search, userId],
  );
  const fresh = useCallback(() => refresh(), [refresh]);
  useRecovery(fresh);
  useSubscription("message.created", fresh);
  useSubscription("message.updated", fresh);
  useSubscription("message.read", fresh);
  useEffect(() => {
    const timer = setTimeout(fresh, 150);
    const poll = setInterval(fresh, live ? 20000 : 4000);
    window.addEventListener("online", fresh);
    window.addEventListener("focus", fresh);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("online", fresh);
      window.removeEventListener("focus", fresh);
    };
  }, [fresh, live]);
  useEffect(() => {
    const node = list.current;
    if (stick.current) node.scrollTop = node.scrollHeight;
    const latest = items.findLast((m) => m.senderId !== userId);
    function read() {
      if (
        !latest ||
        search ||
        document.hidden ||
        document.querySelector('[role="dialog"]') ||
        !document.hasFocus() ||
        !stick.current ||
        latest.seq <= Math.max(row.read, ack.current)
      )
        return;
      ack.current = latest.seq;
      post({ action: "receipt", conversationId: id, seq: latest.seq, read: true })
        .then(load)
        .catch(() => {
          ack.current = 0;
        });
    }
    read();
    node.addEventListener("scroll", read);
    window.addEventListener("focus", read);
    node.addEventListener("focusin", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      node.removeEventListener("scroll", read);
      window.removeEventListener("focus", read);
      node.removeEventListener("focusin", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, [id, items, row.read, search, pending, userId, post, load]);
  async function action(command) {
    report("");
    try {
      await post({ ...command, conversationId: id });
      await Promise.all([load(), fresh()]);
      return true;
    } catch (e) {
      report(e.message);
      return false;
    }
  }
  async function send(command) {
    queue((old) => [...old.filter((p) => p.clientId !== command.clientId), command]);
    const ok = await action(command);
    if (!ok)
      queue((old) =>
        old.map((p) => (p.clientId === command.clientId ? { ...command, failed: true } : p)),
      );
  }
  async function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    typing(row, false);
    if (edit) {
      if (!(await action({ action: "edit", seq: edit.seq, version: edit.version, body: draft })))
        return;
      setEdit(null);
    } else {
      stick.current = true;
      if (search) {
        filter("");
        setItems([]);
        cursor(null);
      }
      void send({
        action: "send",
        body: draft,
        clientId: crypto.randomUUID(),
        replyTo: reply?.seq,
      });
      setReply(null);
    }
    write("");
  }
  return (
    <div className="flex h-[min(72dvh,48rem)] min-h-96 min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b p-3">
        <button aria-label="Back to conversations" onClick={back} className="p-2 lg:hidden">
          <ArrowLeft size={17} />
        </button>
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold wrap-anywhere">{row.name}</h2>
          <p className="text-xs text-muted-foreground">
            {row.typing
              ? "Typing…"
              : row.status === "offline" && row.lastSeen
                ? "Last seen " + new Date(row.lastSeen).toLocaleString()
                : row.status}
          </p>
        </div>
        {["pinned", "muted"].map((key) => (
          <button
            className="rounded-lg border p-2 text-xs"
            key={key}
            onClick={() => action({ action: "preference", key, value: !row[key] })}
          >
            {key === "pinned" ? (row.pinned ? "Unpin" : "Pin") : row.muted ? "Unmute" : "Mute"}
          </button>
        ))}
        <input
          aria-label="Search message history"
          placeholder="Search history"
          type="search"
          className="min-w-0 rounded-lg border p-2 text-xs"
          maxLength={100}
          value={search}
          onChange={(e) => {
            serial.current++;
            filter(e.target.value);
            setItems([]);
            cursor(null);
          }}
        />
      </header>
      <div
        ref={list}
        onScroll={(e) => {
          const n = e.currentTarget;
          stick.current = n.scrollHeight - n.scrollTop - n.clientHeight < 35;
        }}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
        role="log"
        aria-label="Message history"
      >
        {before && (
          <button
            className="mx-auto block text-primary"
            onClick={() => {
              stick.current = false;
              refresh(before);
            }}
          >
            Load earlier
          </button>
        )}
        {!items.length && !pending.length && (
          <p className="py-8 text-center text-muted-foreground">
            {search ? "No matching messages" : "Start the conversation"}
          </p>
        )}
        {items.map((m) => {
          const own = m.senderId === userId;
          return (
            <article
              key={m.seq}
              className={
                "w-fit max-w-[90%] rounded-lg p-3 wrap-anywhere " +
                (own ? "ml-auto bg-accent" : "bg-muted")
              }
            >
              {m.replyTo && (
                <blockquote className="mb-1 border-l-2 border-primary pl-2 text-xs">
                  {m.reply || "Deleted message"}
                </blockquote>
              )}
              <p className="whitespace-pre-wrap">{m.deletedAt ? "Message deleted" : m.body}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <time>{new Date(m.createdAt).toLocaleString()}</time>
                {m.editedAt && "Edited"}
                {own && (
                  <span>
                    {peer.read >= m.seq ? "Read" : peer.delivered >= m.seq ? "Delivered" : "Sent"}
                  </span>
                )}
                {!m.deletedAt && (
                  <>
                    <button
                      className="hover:underline"
                      onClick={() => {
                        setEdit(null);
                        setReply(m);
                        composer.current.focus();
                      }}
                    >
                      Reply
                    </button>
                    {own && now - Date.parse(m.createdAt) <= 900000 && (
                      <>
                        <button
                          onClick={() => {
                            setEdit(m);
                            setReply(null);
                            write(m.body);
                            composer.current.focus();
                          }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm("Delete this message for both people?"))
                              action({ action: "delete", version: m.version, seq: m.seq });
                          }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                    <details>
                      <summary className="cursor-pointer">React</summary>
                      {emojis.map((emoji) => (
                        <button
                          key={emoji}
                          className="p-1 text-base"
                          onClick={() =>
                            action({
                              action: "react",
                              seq: m.seq,
                              emoji: m.reactions.some(
                                (r) => r.userId === userId && r.emoji === emoji,
                              )
                                ? null
                                : emoji,
                            })
                          }
                        >
                          {emoji}
                        </button>
                      ))}
                    </details>
                  </>
                )}
              </div>
              {m.reactions.map((r) => (
                <span key={r.userId} title={r.userId === userId ? "You" : row.name}>
                  {r.emoji}
                </span>
              ))}
            </article>
          );
        })}
        {pending.map(({ failed, ...p }) => (
          <div
            key={p.clientId}
            className="ml-auto w-fit max-w-[90%] rounded-lg border p-3 wrap-anywhere"
          >
            {p.body}{" "}
            {failed ? (
              <button className="underline" onClick={() => send(p)}>
                Retry
              </button>
            ) : (
              "Sending…"
            )}
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="px-3 text-destructive">
          {error}
        </p>
      )}
      {(edit || reply) && (
        <div className="flex gap-2 px-3">
          <span className="truncate">
            {edit ? "Editing" : "Replying to"} · {(edit || reply).body}
          </span>
          <button
            onClick={() => {
              if (edit) write("");
              setEdit(null);
              setReply(null);
            }}
          >
            Cancel
          </button>
        </div>
      )}
      <form onSubmit={submit} className="flex items-end gap-2 border-t p-3">
        <textarea
          rows={2}
          maxLength={4000}
          ref={composer}
          aria-label="Message"
          placeholder="Write a message…"
          className="min-w-0 grow resize-none rounded-lg border bg-background p-2"
          value={draft}
          onChange={(e) => {
            write(e.target.value);
            typing(row, !!e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
        />
        <Button
          disabled={!draft.trim()}
          type="submit"
          aria-label={edit ? "Save edit" : "Send message"}
        >
          <Send size={16} />
        </Button>
      </form>
    </div>
  );
}
