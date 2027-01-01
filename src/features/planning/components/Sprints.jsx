import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import Link from "next/link";
const input = "w-full rounded-lg border bg-card px-3 py-2";
export default function Sprints({ detail, editable, busy, run }) {
  const { project, tasks, sprints } = detail;
  const manage = editable && !detail.taskReadOnly;
  const active = sprints.find((s) => s.state === "active");
  const planned = sprints.filter((s) => s.state === "planned");
  const available = active ? [active, ...planned] : planned;
  function send(action, fields) {
    return run({ action, projectId: project._id, version: project.version, ...fields });
  }
  function task(t, s) {
    return (
      <div key={t._id} className="flex flex-wrap items-center gap-3 border-t py-2">
        <Link
          className="mr-auto break-words font-medium hover:underline"
          href={"?view=projects&q=" + project._id + "&task=" + t._id}
        >
          {t.key} · {t.title}
        </Link>
        <span className="text-xs text-muted-foreground">
          {t.status}
          {t.blocked ? " · Blocked" : ""}
        </span>
        {manage &&
          t.status !== "Done" &&
          (s ? (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                send("sprint-assign", {
                  sprintId: s._id,
                  taskId: t._id,
                  taskVersion: t.version,
                  include: false,
                })
              }
            >
              Return to backlog
            </Button>
          ) : (
            available.length > 0 && (
              <select
                className="max-w-48 rounded-lg border bg-card p-2"
                aria-label={"Assign " + t.key + " to sprint"}
                value=""
                disabled={busy}
                onChange={(e) =>
                  send("sprint-assign", {
                    sprintId: e.target.value,
                    taskId: t._id,
                    taskVersion: t.version,
                    include: true,
                  })
                }
              >
                <option disabled value="">
                  Assign to sprint
                </option>
                {available.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )
          ))}
      </div>
    );
  }
  const backlog = tasks.filter((t) => !t.sprintId && t.type !== "Subtask" && t.status !== "Done");
  return (
    <section className="grid gap-4 text-sm">
      {manage && (
        <Card className="p-4">
          <h2 className="mb-3 font-semibold">Plan a sprint</h2>
          <form
            key={sprints.length}
            className="grid items-end gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              send("sprint-create", Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            <label>
              Sprint name
              <input name="name" required maxLength={80} className={input} />
            </label>
            <label>
              Sprint goal
              <input name="goal" required maxLength={500} className={input} />
            </label>
            <label>
              Sprint start
              <input type="date" required name="start" className={input} />
            </label>
            <label>
              Sprint end
              <input type="date" required name="end" className={input} />
            </label>
            <Button type="submit" disabled={busy}>
              Create sprint
            </Button>
          </form>
        </Card>
      )}
      {available.map((s) => {
        const items = tasks.filter((t) => t.sprintId === s._id);
        const done = items.filter((t) => t.status === "Done").length;
        return (
          <Card key={s._id} className="grid gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">{s.name}</h2>
              <span className="rounded-lg bg-accent px-2 py-1 text-xs text-primary capitalize">
                {s.state}
              </span>
              <span>
                {s.start} – {s.end}
              </span>
            </div>
            <p className="break-words">{s.goal}</p>
            <span>
              {done} of {items.length} done
            </span>
            <progress
              aria-label={s.name + " progress"}
              value={done}
              max={items.length || 1}
              className="h-2 w-full accent-primary"
            />
            {items.map((t) => task(t, s))}
            {manage &&
              (s.state === "planned" ? (
                <Button
                  disabled={busy || !!active}
                  onClick={() => send("sprint-start", { sprintId: s._id })}
                >
                  Start sprint
                </Button>
              ) : (
                <form
                  className="flex flex-wrap items-end gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const carryTo = new FormData(e.currentTarget).get("carryTo") || null;
                    if (
                      confirm(
                        "Close this sprint and freeze its results? Workflow states and deadlines stay unchanged.",
                      )
                    )
                      send("sprint-complete", { sprintId: s._id, carryTo });
                  }}
                >
                  <label>
                    Move incomplete work to
                    <select className={input} name="carryTo">
                      <option value="">Planning backlog</option>
                      {planned.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button type="submit" disabled={busy}>
                    Complete sprint
                  </Button>
                </form>
              ))}
          </Card>
        );
      })}
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Planning backlog · {backlog.length}</h2>
        <p className="text-muted-foreground">
          Unscheduled open tasks. Sprint changes preserve task status and dates. Tasks already done
          at activation are excluded.
        </p>
        {backlog.map((t) => task(t))}
      </Card>
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Sprint velocity</h2>
        <p className="text-muted-foreground">
          Completed top-level tasks at close. Each sprint retains its original results.
        </p>
        {sprints
          .filter((s) => s.state === "completed")
          .map((s) => (
            <div key={s._id} className="grid gap-1 border-t pt-2">
              <strong>
                {s.name} · Velocity {s.done}
              </strong>
              <span>
                {s.initial} at start · {s.done} of {s.total} done at close · {s.total - s.done}{" "}
                carried to {sprints.find((r) => r._id === s.carryTo)?.name || "planning backlog"}
              </span>
            </div>
          ))}
      </Card>
    </section>
  );
}
