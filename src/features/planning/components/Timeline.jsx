import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { localDate } from "../../time/duration";
const day = (value) => value?.slice(0, 10);
const stamp = (date) => Date.parse(date) / 86400000;
export default function Timeline({ detail }) {
  const { project, tasks, milestones } = detail;
  const [today, setToday] = useState("");
  useEffect(() => {
    const update = () => setToday(localDate(new Date()));
    const id = setTimeout(update, 0);
    const interval = setInterval(update, 60000);
    return () => {
      clearTimeout(id);
      clearInterval(interval);
    };
  }, []);
  const rows = [
    {
      label: project.name,
      start: day(project.startAt),
      due: day(project.dueAt),
      project: true,
      done: project.status === "completed",
    },
    ...milestones.map((m) => ({
      label: m.name,
      due: day(m.dueAt),
      marker: true,
      done: !!m.completedAt,
    })),
    ...tasks.map((t) => ({
      label: t.key + " · " + t.title,
      id: t._id,
      start: t.start,
      due: t.due,
      done: t.status === "Done",
      blocked: t.blocked,
      dependencies: t.dependencies,
    })),
  ];
  const dates = rows
    .flatMap((r) => [r.start, r.due])
    .filter(Boolean)
    .sort();
  const min = stamp(dates[0]),
    max = stamp(dates.at(-1)),
    span = max - min + 1;
  const url = (id) => "?view=projects&q=" + project._id + "&task=" + id;
  const map = new Map(tasks.map((t) => [t._id, t]));
  return (
    <Card className="overflow-x-auto p-4 text-sm">
      <h2 className="mb-2 font-semibold">Project schedule</h2>
      <p className="mb-4 text-xs text-muted-foreground">
        ◆ Milestone · Dependency warnings never shift dates.
      </p>
      <div className="min-w-[640px]">
        {dates.length > 0 && (
          <div className="ml-64 flex justify-between pb-2 text-xs text-muted-foreground">
            <span>{dates[0]}</span>
            {span > 1 && <span>{dates.at(-1)}</span>}
          </div>
        )}
        {rows.map((row, i) => {
          const start = row.start || row.due,
            end = row.due || row.start;
          const overdue = !row.done && row.due && row.due < today;
          return (
            <div key={i} className="grid grid-cols-[16rem_1fr] items-center border-t py-3">
              <div className="space-y-1 pr-4 break-words">
                {row.id ? (
                  <Link href={url(row.id)} className="font-medium hover:underline">
                    {row.label}
                  </Link>
                ) : (
                  <strong>{row.label}</strong>
                )}
                <div className="text-xs text-muted-foreground">
                  {row.marker
                    ? row.due
                    : (row.start || "No start") + " – " + (row.due || "No deadline")}
                </div>
                {row.blocked && (
                  <span className="mr-2 text-xs font-semibold text-destructive">Blocked</span>
                )}
                {overdue && <span className="text-xs font-semibold text-destructive">Overdue</span>}
                {row.dependencies?.map((id) => {
                  const dep = map.get(id);
                  return dep ? (
                    <p key={id} className="text-xs">
                      After{" "}
                      <Link className="text-primary underline" href={url(id)}>
                        {dep.key}
                      </Link>
                      {dep.due && row.start && dep.due > row.start && (
                        <span className="text-destructive"> · Dates overlap</span>
                      )}
                    </p>
                  ) : null;
                })}
              </div>
              <div className="relative h-5 rounded-md bg-muted">
                {start &&
                  (row.marker ? (
                    <span
                      className="absolute -translate-x-1/2 text-primary"
                      style={{ left: (100 * (stamp(start) - min + 0.5)) / span + "%" }}
                    >
                      ◆
                    </span>
                  ) : (
                    <div
                      className={
                        "absolute top-1 h-3 min-w-1 rounded-md " +
                        (overdue
                          ? "bg-destructive"
                          : row.project
                            ? "bg-foreground"
                            : row.done
                              ? "bg-muted-foreground"
                              : "bg-primary")
                      }
                      style={{
                        left: (100 * (stamp(start) - min)) / span + "%",
                        width: (100 * (stamp(end) - stamp(start) + 1)) / span + "%",
                      }}
                    />
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
