"use client";
import { useLatestRead } from "@/features/realtime/client/useLatestRead";
import { DateTime } from "luxon";
import { Timestamp, useZone } from "@/features/settings/components/Preferences";
import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useSubscription, useRecovery } from "@/features/realtime/client/RealtimeProvider";
const InboxContext = createContext(null);
export function NotificationProvider({ children, full }) {
  const { workspaceId } = useParams();
  const url = "/api/v1/workspaces/" + workspaceId + "/notifications";
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const seen = useRef(null),
    begin = useLatestRead();
  const load = useCallback(async () => {
    const signal = begin();
    try {
      const response = await fetch(full ? url : url + "?preview=1", { cache: "no-store", signal }),
        result = await response.json();
      if (signal.aborted) return;
      if (!response.ok) throw Error(result.error.message);
      const next = result.data;
      const latest = next.items.slice(0, 20);
      const fresh = latest.filter((n) => !n.readAt && !seen.current?.has(n._id));
      if (
        seen.current &&
        fresh.length &&
        !next.pushKey &&
        next.preferences?.browser &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification("Nexora", { body: "New workspace notification" });
        } catch {
          /* Unsupported browser */
        }
      }
      if (seen.current && fresh.length && next.preferences?.sound) {
        try {
          const Audio = window.AudioContext || window.webkitAudioContext;
          const ctx = new Audio();
          const tone = ctx.createOscillator(),
            gain = ctx.createGain();
          gain.gain.value = 0.04;
          tone.frequency.value = 660;
          tone.connect(gain);
          gain.connect(ctx.destination);
          tone.start();
          tone.stop(ctx.currentTime + 0.12);
          tone.onended = () => ctx.close();
        } catch {
          /* Browser audio policy may block playback. */
        }
      }
      seen.current = new Set(latest.map((n) => n._id));
      setData(next);
      setError("");
    } catch (e) {
      if (!signal.aborted) setError(e.message);
    }
  }, [url, full, begin]);
  useSubscription("notification.created", load);
  useRecovery(load);
  useEffect(() => {
    const start = setTimeout(load, 0),
      timer = setInterval(load, 10000);
    window.addEventListener("focus", load);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [load]);
  async function post(body) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-nexora": "1" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw Error((await res.json()).error.message);
      setError("");
      await load();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <InboxContext.Provider value={{ data, error, post, setError }}>
      {children}
    </InboxContext.Provider>
  );
}
export default function Notifications({ full = false, close }) {
  const { data, error, post } = useContext(InboxContext);
  const zone = useZone();
  const [filter, setFilter] = useState("All");
  const rows = data?.items || [];
  const unread = data?.unread ?? rows.filter((n) => !n.readAt).length;
  const filtered = rows.filter(
    (n) =>
      filter === "All" ||
      (filter === "Unread" && !n.readAt) ||
      (filter === "Mentions" && n.type === "mention") ||
      (filter === "News" && n.type === "news"),
  );
  const field = "w-full rounded-lg border bg-card p-2";
  return (
    <section className="min-w-0 space-y-3 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <strong>
          {full ? "Notification history" : "Notifications"} · {unread} unread
        </strong>
        <Button variant="outline" onClick={() => post({ action: "all" })}>
          Mark all read
        </Button>
      </header>
      <div className="flex flex-wrap gap-1">
        {["All", "Unread", "Mentions", "News"].map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className="rounded-lg px-2 py-1 aria-pressed:bg-accent"
          >
            {f}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={full ? "space-y-2" : "max-h-96 space-y-2 overflow-auto"}>
        {filtered.slice(0, full ? undefined : 20).map((n) => (
          <article key={n._id} className="rounded-lg border p-3">
            <div className="flex justify-between gap-2">
              <strong>{n.title}</strong>
              {!n.readAt && (
                <button
                  className="text-primary"
                  onClick={() => post({ action: "read", id: n._id })}
                >
                  Mark read
                </button>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              <Timestamp value={n.createdAt} />
            </span>
            {(n.projectId || n.conversationId || n.announcementId || n.type === "time") && (
              <Link
                className="block text-primary"
                onClick={() => {
                  post({ action: "read", id: n._id });
                  close?.();
                }}
                href={
                  n.projectId
                    ? "?view=projects&q=" + n.projectId + (n.taskId ? "&task=" + n.taskId : "")
                    : n.conversationId
                      ? "?view=messages&q=" + n.conversationId
                      : n.type === "time"
                        ? "?view=time"
                        : "?view=notifications#news-" + n.announcementId
                }
              >
                Open
              </Link>
            )}
          </article>
        ))}
        {!data && !error && <p role="status">Loading notifications…</p>}
        {data && !filtered.length && (
          <p className="py-6 text-center text-muted-foreground">No notifications yet</p>
        )}
      </div>
      {!full ? (
        <Link href="?view=notifications" onClick={close} className="block text-center text-primary">
          View full history
        </Link>
      ) : (
        <>
          <NotificationPreferences />
          {data?.admin && (
            <details>
              <summary>Compose announcement</summary>
              <form
                className="grid gap-2 p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  post({
                    action: "announce",
                    title: f.get("title"),
                    message: f.get("message"),
                    priority: f.get("priority"),
                    audience: f.getAll("audience"),
                    attachments: f.get("attachments").split("\n").filter(Boolean),
                    pinned: f.has("pinned"),
                    publishAt: f.get("publish")
                      ? DateTime.fromISO(f.get("publish"), { zone }).toUTC().toISO()
                      : new Date().toISOString(),
                    expiresAt: f.get("expiry")
                      ? DateTime.fromISO(f.get("expiry"), { zone }).toUTC().toISO()
                      : null,
                  });
                }}
              >
                <input
                  name="title"
                  required
                  placeholder="Title"
                  aria-label="Title"
                  className={field}
                />
                <textarea
                  name="message"
                  required
                  placeholder="Message"
                  aria-label="Message"
                  className={field}
                />
                <select name="priority" aria-label="Priority" className={field}>
                  {["Normal", "Important", "Urgent"].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
                <label>
                  Audience (none selected = all)
                  <select name="audience" multiple className={field}>
                    {data.members.map((m) => (
                      <option value={m.userId} key={m.userId}>
                        {m.name || m.userId} · {m.role}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Attachment HTTPS links
                  <textarea name="attachments" className={field} />
                </label>
                <label>
                  <input name="pinned" type="checkbox" /> Pin announcement
                </label>
                <label>
                  Publish at (optional) {zone}
                  <input name="publish" type="datetime-local" className={field} />
                </label>
                <label>
                  Expires at {zone}
                  <input name="expiry" type="datetime-local" className={field} />
                </label>
                <Button type="submit">Publish or schedule</Button>
              </form>
            </details>
          )}
          <h2 className="font-semibold">Company news</h2>
          {data?.news?.map((n) => (
            <article id={"news-" + n._id} key={n._id} className="rounded-lg border p-4 space-y-2">
              <strong>
                {n.pinned ? "Pinned · " : ""}
                {n.title} · {n.priority}
              </strong>
              <p className="whitespace-pre-wrap break-words">{n.message}</p>
              <p>
                {n.publishedAt ? "Published" : "Scheduled"} · {<Timestamp value={n.publishAt} />}
              </p>
              {n.attachments.map((a) => (
                <a
                  key={a}
                  href={a}
                  rel="noreferrer"
                  target="_blank"
                  className="block text-primary break-all"
                >
                  {a}
                </a>
              ))}
              {data.admin && <p>{n.acknowledgements} acknowledged</p>}
              {rows.find((r) => r.announcementId === n._id && !r.acknowledgedAt) && (
                <Button
                  onClick={() =>
                    post({
                      action: "acknowledge",
                      id: rows.find((r) => r.announcementId === n._id)._id,
                    })
                  }
                >
                  Acknowledge
                </Button>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}

export function NotificationPreferences() {
  const { data, post, setError, error } = useContext(InboxContext);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Notification preferences</summary>
        <form
          key={JSON.stringify(data?.preferences)}
          className="grid gap-2 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            let browser = f.has("browser");
            if (browser)
              browser =
                typeof Notification !== "undefined" &&
                (await Notification.requestPermission()) === "granted";
            let subscription = null;
            if (browser && data?.pushKey) {
              try {
                await navigator.serviceWorker.register("/notifications-sw.js");
                const registration = await navigator.serviceWorker.ready;
                subscription = await registration.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: data.pushKey,
                });
              } catch {
                return setError("Unable to register browser push on this device.");
              }
            }
            post({
              subscription,
              action: "preferences",
              sound: f.has("sound"),
              browser,
              disabled: f.getAll("disabled"),
            });
          }}
        >
          <label>
            <input name="sound" type="checkbox" defaultChecked={data?.preferences?.sound} /> Sounds
          </label>
          <label>
            <input name="browser" type="checkbox" defaultChecked={data?.preferences?.browser} />{" "}
            Browser alerts
          </label>
          {[
            "message",
            "mention",
            "contact",
            "task",
            "deadline",
            "project",
            "permission",
            "member",
            "time",
          ].map((t) => (
            <label key={t}>
              <input
                type="checkbox"
                name="disabled"
                value={t}
                defaultChecked={data?.preferences?.disabled.includes(t)}
              />{" "}
              Disable {t}
            </label>
          ))}
          <Button type="submit">Save preferences</Button>
        </form>
      </details>
    </>
  );
}
