"use client";
import { Timestamp } from "@/features/settings/components/Preferences";
import { useState, useEffect, createContext, useContext, useCallback } from "react";
import { Star } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { sections } from "../../dashboard/navigation";
import { destination, keyOf } from "../targets";
const Context = createContext(null);
async function request(url, body) {
  const response = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-nexora": "1" },
          body: JSON.stringify(body),
          keepalive: true,
        }
      : { cache: "no-store" },
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error.message);
  return result.data;
}
export function LibraryProvider({ workspaceId, children, view }) {
  const api = "/api/v1/workspaces/" + workspaceId + "/discovery";
  const [snapshot, setStars] = useState(null),
    [error, report] = useState("");
  const refresh = useCallback(async () => {
    try {
      setStars({ view, items: (await request(api + "?view=starred")).items });
      report("");
    } catch (e) {
      setStars(null);
      report(e.message);
    }
  }, [api, view]);
  const stars = snapshot?.view === view ? snapshot.items : null;
  useEffect(() => {
    const start = setTimeout(refresh, 0);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(start);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh, view]);
  const visit = useCallback(
    (kind, id, link) =>
      request(api, { action: "visit", target: { kind, id, link } }).catch(() => {}),
    [api],
  );
  return (
    <Context.Provider value={{ api, stars, visit, refresh }}>
      {error && <p role="alert">{error}</p>}
      {children}
    </Context.Provider>
  );
}
export function Favorite({ kind, id, link, track = false }) {
  const { api, stars, visit, refresh } = useContext(Context);
  const [busy, setBusy] = useState(false),
    [error, report] = useState("");
  useEffect(() => {
    if (track) visit(kind, id, link);
  }, [visit, kind, id, link, track]);
  const target = { kind, id, link };
  const active = stars?.some((s) => keyOf(s) === keyOf(target)) ?? false;
  const title = (active ? "Unstar " : "Star ") + kind;
  return (
    <>
      <button
        type="button"
        aria-label={title}
        title={title}
        aria-pressed={active}
        disabled={!stars || busy}
        className="rounded-lg p-2 text-muted-foreground hover:bg-muted aria-pressed:text-primary"
        onClick={async () => {
          setBusy(true);
          report("");
          try {
            await request(api, { action: "star", enabled: !active, target });
            await refresh();
          } catch (e) {
            report(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Star size={17} fill={active ? "currentColor" : "none"} />
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
export function ResourceLink({ id, link, children, className, close }) {
  const { visit } = useContext(Context);
  return (
    <a
      href={link}
      target="_blank"
      rel="noreferrer"
      className={className}
      onClick={() => {
        visit("resource", id, link);
        close?.();
      }}
    >
      {children}
    </a>
  );
}
function Target({ item, close }) {
  const className = "min-w-0 flex-1 break-all rounded-lg font-medium hover:underline";
  return item.kind === "resource" ? (
    <ResourceLink {...item} className={className} close={close}>
      {item.label}
    </ResourceLink>
  ) : (
    <Link
      aria-label={close ? item.label + " · " + item.kind : undefined}
      className={className}
      href={destination(item)}
      onClick={close}
    >
      {item.label}
    </Link>
  );
}
function useResults(params, delay = 0) {
  const { api } = useContext(Context);
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!params) return;
    let active = true;
    const timer = setTimeout(
      () =>
        request(api + "?" + params)
          .then((data) => {
            if (active) setState({ params, ...data });
          })
          .catch((e) => {
            if (active) setState({ params, error: e.message });
          }),
      delay,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, params, delay]);
  return state?.params === params ? state : null;
}
export function Discovery({ view, projectId }) {
  const { api, stars } = useContext(Context);
  const [revision, reload] = useState(0),
    [error, report] = useState("");
  const state = useResults(
    view === "starred"
      ? ""
      : "view=" + view + (projectId ? "&projectId=" + projectId : "") + "&page=" + revision,
  );
  const rows = view === "starred" ? stars : state?.items;
  return (
    <section className="grid min-w-0 gap-3">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{projectId ? "Project activity" : sections[view]}</h1>
        {view === "recents" && state?.limit && (
          <form
            className="flex items-center gap-2 text-sm"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await request(api, {
                  action: "limit",
                  limit: Number(new FormData(e.currentTarget).get("limit")),
                });
                reload((n) => n + 1);
                report("");
              } catch (e) {
                report(e.message);
              }
            }}
          >
            <label>
              History limit{" "}
              <input
                name="limit"
                className="w-20 rounded-lg border bg-card p-2"
                required
                type="number"
                min="1"
                max="100"
                defaultValue={state.limit}
              />
            </label>
            <Button variant="outline" type="submit">
              Apply
            </Button>
          </form>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {state?.error ? (
        <p role="alert">{state.error}</p>
      ) : !rows ? (
        <p role="status">Loading…</p>
      ) : !rows.length ? (
        <p className="rounded-[10px] border p-6 text-muted-foreground">Nothing here yet.</p>
      ) : (
        rows.map((row) => {
          const event = view === "activity",
            item = event ? row.target : row;
          return (
            <article
              key={event ? row.eventId : keyOf(row)}
              className="flex min-w-0 flex-wrap items-center gap-3 rounded-[10px] border bg-card p-4 text-sm"
            >
              <div className="grid min-w-0 flex-1 gap-1">
                {event ? (
                  <p>
                    <strong>{row.actor}</strong> · {row.action}
                  </p>
                ) : (
                  <span className="text-xs text-muted-foreground capitalize">{row.kind}</span>
                )}
                {item && <Target item={item} />}
                {row.summary && <p className="whitespace-pre-wrap break-words">{row.summary}</p>}
                <time className="text-xs text-muted-foreground" dateTime={row.at}>
                  {view === "recents" ? "Last opened " : view === "starred" ? "Starred " : ""}
                  {<Timestamp value={row.at} />}
                </time>
              </div>
              {!event && <Favorite {...item} />}
            </article>
          );
        })
      )}
    </section>
  );
}
export function SearchPanel({ views, close }) {
  const [q, setQuery] = useState(""),
    [page, setPage] = useState(0);
  const term = q.trim();
  const state = useResults(
    term ? "view=search&q=" + encodeURIComponent(term) + "&page=" + page : "",
    250,
  );
  const pages = page
    ? []
    : views.filter((v) => sections[v].toLowerCase().includes(term.toLowerCase()));
  return (
    <div
      onKeyDown={(e) => {
        if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
        const links = [...e.currentTarget.querySelectorAll("input,a")];
        const next = links.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
        e.preventDefault();
        links[(next + links.length) % links.length]?.focus();
      }}
    >
      <Input
        aria-label="Search"
        maxLength={80}
        placeholder="Projects, tasks, people, resources and chats"
        className="my-4"
        value={q}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(0);
        }}
      />
      <div className="grid max-h-[50dvh] overflow-y-auto text-sm">
        {pages.map((v) => (
          <Link
            key={v}
            href={"?view=" + v}
            className="rounded-lg p-3 hover:bg-muted"
            onClick={close}
          >
            {sections[v]}
          </Link>
        ))}
        {state?.items?.map((item) => (
          <div key={keyOf(item)} className="flex items-center gap-2 rounded-lg p-3 hover:bg-muted">
            <Target item={item} close={close} />
            <span className="text-xs text-muted-foreground capitalize">{item.kind}</span>
          </div>
        ))}
        <p role="status">
          {!term
            ? ""
            : !state
              ? "Searching…"
              : state.error ||
                (!pages.length && !state.items.length ? "No matches in this workspace." : "")}
        </p>
      </div>
      {(page > 0 || state?.more) && (
        <div className="flex justify-between">
          <Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button variant="outline" disabled={!state?.more} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
