"use client";
import { useZone } from "@/features/settings/components/Preferences";
import { useEffect, useState } from "react";
import Link from "next/link";
import { DateTime } from "luxon";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
function destination(e) {
  if (e.newsId) return "?view=notifications#news-" + e.newsId;
  return (
    "?view=projects&q=" +
    e.projectId +
    (e.taskId
      ? "&task=" + e.taskId
      : "&section=" + (e.kind.startsWith("Sprint") ? "Sprints" : "Timeline"))
  );
}
export default function Calendar({ workspaceId }) {
  const zone = useZone();
  const [anchor, set] = useState(null),
    [mode, select] = useState("month"),
    [result, show] = useState(null),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => set(DateTime.now().setZone(zone).startOf("day")), 0);
    return () => clearTimeout(timer);
  }, [zone]);
  const first = anchor?.startOf(mode),
    last = anchor?.endOf(mode);
  const query = anchor
    ? new URLSearchParams({
        from: first.toISODate(),
        to: last.toISODate(),
        zone: anchor.zoneName,
      }).toString()
    : "";
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v1/workspaces/" + workspaceId + "/calendar?" + query, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw Error(body.error.message);
        if (!controller.signal.aborted) show({ query, items: body.data.items });
      } catch (e) {
        if (!controller.signal.aborted) show({ query, error: e.message });
      }
    }
    load();
    return () => controller.abort();
  }, [workspaceId, query, attempt]);
  if (!anchor) return <p role="status">Loading calendar…</p>;
  const days = [];
  for (let date = first; date <= last; date = date.plus({ days: 1 })) days.push(date);
  const move = (step) => set(first.plus({ [mode]: step }));
  const today = DateTime.now().setZone(zone).toISODate();
  const ready = result?.query === query;
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Project schedules and reviews · {anchor.zoneName}
          </p>
        </div>
        <div className="flex rounded-lg border bg-card p-1">
          {["day", "week", "month"].map((m) => (
            <button
              key={m}
              className="rounded-md px-3 py-2 text-sm font-medium aria-pressed:bg-accent aria-pressed:text-primary"
              aria-pressed={m === mode}
              onClick={() => select(m)}
            >
              {{ day: "Daily", week: "Weekly", month: "Monthly" }[m]}
            </button>
          ))}
        </div>
      </header>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-4">
          <h2 className="mr-auto text-lg font-semibold">
            {mode === "week"
              ? first.toFormat("d LLL") + " – " + last.toFormat("d LLL yyyy")
              : anchor.toFormat(mode === "day" ? "ccc, d LLL yyyy" : "LLLL yyyy")}
          </h2>
          <Button
            variant="outline"
            onClick={() => set(DateTime.now().setZone(zone).startOf("day"))}
          >
            Today
          </Button>
          <Button variant="outline" aria-label="Previous period" onClick={() => move(-1)}>
            <ChevronLeft size={16} />
          </Button>
          <Button variant="outline" aria-label="Next period" onClick={() => move(1)}>
            <ChevronRight size={16} />
          </Button>
        </div>
        {!ready ? (
          <p className="p-5" role="status">
            Loading events…
          </p>
        ) : result.error ? (
          <p role="alert" className="p-5">
            {result.error} <button onClick={() => retry(attempt + 1)}>Retry</button>
          </p>
        ) : (
          <>
            {mode !== "day" && (
              <div className="hidden grid-cols-7 border-t bg-muted text-center text-xs font-semibold lg:grid">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                  <span key={day} className="p-2">
                    {day}
                  </span>
                ))}
              </div>
            )}
            <div className={mode === "day" ? "" : "lg:grid lg:grid-cols-7"}>
              {days.map((day, i) => {
                const date = day.toISODate(),
                  events = result.items.filter((e) => e.date === date);
                return (
                  <div
                    key={date}
                    style={
                      i === 0 && mode === "month" ? { gridColumnStart: first.weekday } : undefined
                    }
                    className={
                      "min-w-0 border-t border-r p-2 " + (mode === "month" ? "lg:min-h-28" : "")
                    }
                  >
                    <button
                      aria-label={"Open " + date}
                      className={
                        "mb-1 rounded-md px-2 py-1 text-xs font-semibold " +
                        (today === date ? "bg-primary text-primary-foreground" : "hover:bg-muted")
                      }
                      onClick={() => {
                        set(day);
                        select("day");
                      }}
                    >
                      <span className={mode === "day" ? "" : "lg:hidden"}>
                        {day.toFormat("ccc, LLL ")}{" "}
                      </span>
                      {day.day}
                    </button>
                    {(mode === "month" ? events.slice(0, 3) : events).map((e, j) => (
                      <Link
                        key={j}
                        title={e.kind + " · " + e.title}
                        className="mb-1 block rounded-md border-l-2 border-primary bg-accent p-2 text-xs hover:underline"
                        href={destination(e)}
                      >
                        <strong className="block text-primary">{e.kind}</strong>
                        <span
                          className={mode === "month" ? "line-clamp-2 break-words" : "break-words"}
                        >
                          {e.title}
                        </span>
                        {mode !== "month" && e.project && (
                          <span className="block break-words text-muted-foreground">
                            {e.project}
                          </span>
                        )}
                      </Link>
                    ))}
                    {mode === "month" && events.length > 3 && (
                      <button
                        className="text-xs text-primary"
                        onClick={() => {
                          set(day);
                          select("day");
                        }}
                      >
                        +{events.length - 3} more
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {!result.items.length && (
              <p className="border-t p-4 text-sm text-muted-foreground">
                No events in this period.
              </p>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
