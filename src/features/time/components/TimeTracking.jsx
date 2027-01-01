"use client";
import { useState } from "react";
import { Clock, Pause, Play } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogClose,
} from "@/components/ui/Dialog";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { duration, elapsed, localDate } from "../duration";
import { useTimesheet } from "./useTimesheet";
const field = "rounded-lg border bg-card p-2.5 text-sm min-w-0";
import { useSettings } from "@/features/settings/components/Preferences";
import { DateTime } from "luxon";
function total(snapshot, now) {
  return snapshot.rows.reduce(
    (sum, r) =>
      sum +
      duration(r.intervals, now, Date.parse(snapshot.range.start), Date.parse(snapshot.range.end)),
    0,
  );
}
export function HoursToday({ workspaceId }) {
  const { snapshot, now } = useTimesheet(workspaceId);
  return snapshot ? (total(snapshot, now) / 3600000).toFixed(2) + " h" : "—";
}
export default function TimeTracking({ workspaceId, projects, tasks, team, admin, userId }) {
  const p = useSettings().profile?.preferences;
  const zone = p?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const stamp = (value, dateOnly = false) =>
    DateTime.fromJSDate(new Date(value), { zone }).toFormat(
      (p?.dateFormat || "yyyy-MM-dd") +
        (dateOnly ? "" : p?.timeFormat === "12" ? " hh:mm a" : " HH:mm"),
    );
  const span = (i) => stamp(i.start) + " – " + (i.end ? stamp(i.end) : "Running");
  const [day, setDay] = useState(""),
    [mode, setMode] = useState("Daily"),
    [employee, setEmployee] = useState("");
  const [project, setProject] = useState(""),
    [modal, show] = useState(null);
  const { snapshot, now, error, busy, send, report } = useTimesheet(
    workspaceId,
    day,
    mode,
    employee,
  );
  const alert = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
  if (!snapshot) return alert || <p role="status">Loading work sessions…</p>;
  const { current, rows, pending, range } = snapshot;
  function title(row) {
    const task = tasks.find((t) => t._id === row.taskId);
    return (
      (projects.find((p) => p._id === row.projectId)?.name || "Unavailable project") +
      (task ? " · " + task.key + " " + task.title : "")
    );
  }
  const person = (id) => team.find((p) => p.id === id)?.name || "Workspace member";
  const checkout = modal?.index === undefined;
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (checkout && !data.summary.trim()) return report("Describe the work before checking out.");
    if (!checkout) {
      if (!data.reason.trim()) return report("Enter a reason.");
      for (const key of ["start", "end"])
        data[key] = DateTime.fromISO(data[key], { zone }).toUTC().toISO();
    }
    if (
      await send(
        checkout
          ? { action: "checkout", ...data }
          : { action: "correct", index: modal.index, ...data },
        modal.row,
      )
    )
      show(null);
  }
  const timeInput = (value) => {
    return DateTime.fromISO(value, { zone }).toFormat("yyyy-MM-dd\u0027T\u0027HH:mm:ss.SSS");
  };
  return (
    <section className="min-w-0 space-y-5 text-sm">
      <div>
        <h1 className="text-2xl font-semibold">Time Tracking</h1>
        <p className="text-muted-foreground">Project work · {zone}</p>
      </div>
      {!modal && alert}
      <Card className="grid gap-4 p-5">
        <div className="flex items-center gap-3">
          <Clock className="text-primary" />
          <strong>{current?.state || "Ready to work"}</strong>
          <span className="ml-auto text-2xl font-semibold tabular-nums">
            {elapsed(current ? duration(current.intervals, now) : 0)}
          </span>
        </div>
        {current ? (
          <>
            <p>
              {title(current)} · Started {stamp(current.checkInAt)}
            </p>
            <div className="flex flex-wrap gap-2">
              {current.state === "Working" ? (
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => send({ action: "pause" }, current)}
                >
                  <Pause size={16} />
                  Pause
                </Button>
              ) : (
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => send({ action: "resume" }, current)}
                >
                  <Play size={16} />
                  Resume
                </Button>
              )}
              <Button
                disabled={busy}
                onClick={() => {
                  report("");
                  show({ row: current });
                }}
              >
                Checkout
              </Button>
            </div>
          </>
        ) : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              send({
                action: "check-in",
                projectId: project,
                taskId: new FormData(e.currentTarget).get("task") || null,
              });
            }}
          >
            <label className="grid min-w-0 grow gap-1">
              Work project
              <select
                required
                className={field}
                value={project}
                onChange={(e) => setProject(e.target.value)}
              >
                <option value="">Select project</option>
                {projects
                  .filter((p) => snapshot.allowed.includes(p._id))
                  .map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="grid min-w-0 grow gap-1">
              Work task
              <select name="task" className={field} key={project}>
                <option value="">Project only</option>
                {tasks
                  .filter((t) => t.projectId === project)
                  .map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.key} · {t.title}
                    </option>
                  ))}
              </select>
            </label>
            <Button type="submit" disabled={!project || busy}>
              Check in
            </Button>
            {!snapshot.allowed.length && (
              <p>Join a project as a contributor or lead to track work.</p>
            )}
          </form>
        )}
      </Card>
      {pending.length > 0 && (
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Correction requests</h2>
          {pending.map((row) => {
            const c = row.corrections.at(-1);
            return (
              <div key={row._id} className="space-y-2 border-t pt-3 wrap-anywhere">
                <strong>
                  {person(row.userId)} · {title(row)}
                </strong>
                <p>
                  {span(c.before)} → {span(c.after)}
                </p>
                <p>{c.reason}</p>
                <div className="flex gap-2">
                  {[true, false].map((approve) => (
                    <Button
                      key={String(approve)}
                      variant={approve ? "primary" : "outline"}
                      disabled={busy}
                      onClick={() => send({ action: "decide", approve }, row)}
                    >
                      {approve ? "Approve" : "Reject"}
                    </Button>
                  ))}
                </div>
              </div>
            );
          })}
        </Card>
      )}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Timesheet</h2>
          <strong className="tabular-nums">{elapsed(total(snapshot, now))} active</strong>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Timesheet period"
            className={field}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {["Daily", "Weekly", "Monthly"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <input
            type="date"
            className={field}
            aria-label="Timesheet date"
            value={day || localDate(new Date(now), zone)}
            onChange={(e) => setDay(e.target.value)}
          />
          {admin && (
            <select
              className={field}
              aria-label="Employee"
              value={employee}
              onChange={(e) => setEmployee(e.target.value)}
            >
              <option value="">My sessions</option>
              {team
                .filter((p) => p.id !== userId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          )}
        </div>
        <p className="text-muted-foreground">
          {stamp(range.start, true)} – {stamp(Date.parse(range.end) - 1, true)}
        </p>
        {!rows.length && <p>No active intervals in this period.</p>}
        {rows.map((r) => (
          <details key={r._id} className="space-y-3 border-t pt-3 wrap-anywhere">
            <summary className="cursor-pointer">
              <strong>{title(r)}</strong> · {r.state} ·{" "}
              {elapsed(duration(r.intervals, now, Date.parse(range.start), Date.parse(range.end)))}
              <p className="mt-1 text-muted-foreground">
                {stamp(r.checkInAt)} {r.checkoutAt && " – " + stamp(r.checkoutAt)}
              </p>
            </summary>
            {r.summary && <p className="whitespace-pre-wrap">{r.summary}</p>}
            {r.blockers && <p>Blockers · {r.blockers}</p>}
            {r.nextSteps && <p>Next steps · {r.nextSteps}</p>}
            {r.intervals.map((i, index) => (
              <div className="flex flex-wrap items-center justify-between gap-2" key={index}>
                {span(i)}
                {!r.open && !r.pending && r.userId === userId && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      report("");
                      show({ row: r, index });
                    }}
                  >
                    Request correction
                  </Button>
                )}
              </div>
            ))}
            {r.corrections?.map((c) => (
              <p key={c._id}>
                {c.status} · {stamp(c.requestedAt)} · {c.reason} · {span(c.before)} →{" "}
                {span(c.after)} {c.decidedAt && person(c.decidedBy) + " · " + stamp(c.decidedAt)}
              </p>
            ))}
          </details>
        ))}
      </Card>
      <Dialog
        open={!!modal}
        onOpenChange={() => {
          show(null);
          report("");
        }}
      >
        {modal && (
          <DialogContent>
            <DialogTitle className="text-lg font-semibold">
              {checkout ? "Checkout" : "Request correction"}
            </DialogTitle>
            <DialogDescription>{title(modal.row)}</DialogDescription>
            <form
              className="mt-4 grid gap-3 text-sm [&_label]:grid [&_label]:gap-1"
              onSubmit={submit}
            >
              {alert}
              {checkout ? (
                [
                  ["summary", "Work summary"],
                  ["blockers", "Blockers (optional)"],
                  ["nextSteps", "Next steps (optional)"],
                ].map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <textarea
                      required={k === "summary"}
                      name={k}
                      maxLength={2000}
                      className={field}
                      placeholder={k === "summary" ? "What did you work on?" : ""}
                    />
                  </label>
                ))
              ) : (
                <>
                  {["start", "end"].map((k) => (
                    <label key={k}>
                      Corrected {k}
                      <input
                        type="datetime-local"
                        step="0.001"
                        required
                        name={k}
                        className={field}
                        defaultValue={timeInput(modal.row.intervals[modal.index][k])}
                      />
                    </label>
                  ))}
                  <label>
                    Reason
                    <textarea className={field} required name="reason" maxLength={2000} />
                  </label>
                </>
              )}
              <div className="flex gap-2">
                <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
                <Button disabled={busy} type="submit">
                  {checkout ? "Submit checkout" : "Submit request"}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
