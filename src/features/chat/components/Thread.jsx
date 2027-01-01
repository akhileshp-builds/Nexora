"use client";
import { Timestamp } from "@/features/settings/components/Preferences";
import { useEffect, useState, useRef, useCallback } from "react";
import { RoomDialog, Avatar, TextLinks, Convert, uploadFile } from "./Rooms";
import { ArrowLeft, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRecovery, useSubscription } from "@/features/realtime/client/RealtimeProvider";
import { useChat } from "./ChatProvider";
const emojis = ["👍", "❤️", "😂", "🎉", "👀"];
export default function Thread({ row, back }) {
  const [now, tick] = useState(0);
  useEffect(() => {
    const init = setTimeout(() => tick(Date.now()), 0),
      timer = setInterval(() => tick(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);
  const { post, url, userId, load, typing, live } = useChat();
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
  const [pins, setPins] = useState([]),
    [receipts, setReceipts] = useState([]),
    [mentions, mention] = useState([]),
    [file, attach] = useState(null),
    [uploading, upload] = useState(false);
  const name = (id) => row.people?.find((p) => p.id === id)?.name || "Former member";
  const moderator = ["owner", "admin"].includes(row.role) && !row.readOnly;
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
        setPins(data.pinned);
        setReceipts(data.receipts);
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
    if (uploading || (!draft.trim() && !file)) return;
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
        body: draft.trim() || file.name,
        attachment: file?.id,
        mentions,
        clientId: crypto.randomUUID(),
        replyTo: reply?.seq,
      });
      setReply(null);
      attach(null);
      mention([]);
    }
    write("");
  }
  return (
    <div className="flex h-[min(72dvh,48rem)] min-h-96 min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b p-3">
        {back && (
          <button aria-label="Back to conversations" onClick={back} className="p-2 lg:hidden">
            <ArrowLeft size={17} />
          </button>
        )}
        <Avatar room={row} />
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold wrap-anywhere">{row.name}</h2>
          <p className="text-xs text-muted-foreground">
            {row.kind ? (
              row.description || row.kind + " channel"
            ) : row.typing ? (
              "Typing…"
            ) : row.status === "offline" && row.lastSeen ? (
              <>
                Last seen <Timestamp value={row.lastSeen} />
              </>
            ) : (
              row.status
            )}
          </p>
        </div>
        {row.kind && <RoomDialog room={row} />}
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
      {pins.length > 0 && (
        <details className="max-h-32 overflow-auto border-b p-2">
          <summary className="cursor-pointer text-primary">Pinned messages ({pins.length})</summary>
          {pins.map((p) => (
            <p key={p.seq} className="border-t p-2 wrap-anywhere">
              <TextLinks body={p.body} />
              {moderator && (
                <button
                  className="ml-2 text-primary"
                  onClick={() =>
                    action({ action: "pin", seq: p.seq, version: p.version, value: false })
                  }
                >
                  Unpin
                </button>
              )}
            </p>
          ))}
        </details>
      )}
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
              {row.kind && <strong className="text-xs">{own ? "You" : name(m.senderId)}</strong>}
              {m.mentions?.map((id) => (
                <span key={id} className="ml-1 rounded bg-card px-1 text-xs text-primary">
                  @{name(id)}
                </span>
              ))}
              {m.replyTo && (
                <blockquote className="mb-1 border-l-2 border-primary pl-2 text-xs">
                  {m.reply || "Deleted message"}
                </blockquote>
              )}
              <p className="whitespace-pre-wrap">
                {m.deletedAt ? "Message deleted" : <TextLinks body={m.body} />}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {m.file &&
                  (m.file.status === "clean" ? (
                    <a className="underline" href={url + "/files?id=" + m.file._id}>
                      {m.file.name} · Download
                    </a>
                  ) : (
                    <span>
                      {m.file.name} · {m.file.status === "blocked" ? "Blocked" : "Awaiting scan"}
                    </span>
                  ))}
                <time>{<Timestamp value={m.createdAt} />}</time>
                {m.editedAt && "Edited"}
                {row.kind ? (
                  <details>
                    <summary className="cursor-pointer">
                      Read by {receipts.filter((p) => p.baseline < m.seq && p.read >= m.seq).length}
                    </summary>
                    {receipts
                      .filter((p) => p.baseline < m.seq)
                      .map((p) => (
                        <div key={p.userId}>
                          {name(p.userId)} ·{" "}
                          {p.read >= m.seq ? "Read" : p.delivered >= m.seq ? "Delivered" : "Sent"}
                        </div>
                      ))}
                  </details>
                ) : (
                  own && (
                    <span>
                      {peer.read >= m.seq ? "Read" : peer.delivered >= m.seq ? "Delivered" : "Sent"}
                    </span>
                  )
                )}
                {!m.deletedAt && !row.readOnly && (
                  <>
                    <Convert row={row} message={m} />
                    {moderator && (
                      <button
                        onClick={() =>
                          action({
                            action: "pin",
                            seq: m.seq,
                            value: !m.pinned,
                            version: m.version,
                          })
                        }
                      >
                        {m.pinned ? "Unpin" : "Pin message"}
                      </button>
                    )}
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
      {row.readOnly ? (
        <p className="border-t p-3">Read-only project channel</p>
      ) : (
        <>
          {!edit && (
            <div className="flex flex-wrap items-center gap-3 px-3 text-xs">
              <label className="cursor-pointer rounded-lg border p-2 focus-within:ring-2">
                {uploading ? "Uploading…" : "Attach file"}
                <input
                  className="sr-only"
                  type="file"
                  disabled={uploading}
                  accept=".pdf,.png,.jpg,.jpeg,.txt"
                  onChange={async (e) => {
                    const selected = e.target.files[0];
                    e.target.value = "";
                    if (!selected) return;
                    report("");
                    upload(true);
                    try {
                      attach(await uploadFile(url, id, selected));
                    } catch (err) {
                      report(err.message);
                    } finally {
                      upload(false);
                    }
                  }}
                />
              </label>
              {file ? (
                <button onClick={() => attach(null)}>{file.name} ×</button>
              ) : (
                <span>PDF, PNG, JPEG or TXT · 4 MiB</span>
              )}
              {row.kind && (
                <details className="max-h-28 overflow-auto">
                  <summary className="cursor-pointer">@ Mention ({mentions.length})</summary>
                  {row.people
                    .filter((p) => p.active && p.id !== userId)
                    .map((p) => (
                      <label key={p.id} className="block p-1">
                        <input
                          type="checkbox"
                          checked={mentions.includes(p.id)}
                          onChange={(e) =>
                            mention(
                              e.target.checked
                                ? [...mentions, p.id]
                                : mentions.filter((i) => i !== p.id),
                            )
                          }
                        />{" "}
                        {p.name}
                      </label>
                    ))}
                </details>
              )}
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
              disabled={uploading || (!draft.trim() && (!file || !!edit))}
              type="submit"
              aria-label={edit ? "Save edit" : "Send message"}
            >
              <Send size={16} />
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
