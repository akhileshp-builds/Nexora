"use client";
import { useState, useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/Dialog";
import { destinations, ordered } from "../workflow";
import { TaskList, control } from "./TaskList";
import Board from "./Board";
import { Favorite } from "@/features/discovery/components/Library";
import TaskForm from "./TaskForm";

export default function TaskPanel({ detail, board, initialTask }) {
  const { userId, project, role, people, members, comments } = detail;
  const writable = !detail.taskReadOnly && role !== "viewer" && !project.archivedAt,
    lead = role === "lead";
  const [selected, open] = useState(initialTask);
  const [error, report] = useState("");
  const [busy, start] = useTransition();
  const [tasks, preview] = useOptimistic(detail.tasks);
  const router = useRouter();
  const t = tasks.find((row) => row._id === selected);
  const name = (id) =>
    id ? people.find((p) => p.id === id)?.name || "Former member" : "Unassigned";
  const eligible = members.filter(
    (m) => !m.taskReadOnly && m.role !== "viewer" && people.some((p) => p.id === m.userId),
  );
  const canDrag = (row) =>
    writable && !busy && (lead || row.assignee === userId || row.reviewer === userId);
  function send(command, row = t, next) {
    if (busy) return;
    report("");
    start(async () => {
      if (next) preview(next);
      try {
        const res = await fetch("/api/v1/workspaces/" + project.workspaceId + "/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-nexora": "1" },
          body: JSON.stringify({
            ...command,
            projectId: project._id,
            ...(row ? { taskId: row._id, version: row.version } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          report(data.error.message);
          if (res.status === 409) {
            open("");
            router.refresh();
          }
          return;
        }
        if (command.action !== "comment") open("");
        start(() => router.refresh());
      } catch {
        report("Could not confirm this change. Refresh to check the saved task.");
      }
    });
  }
  function move(row, status, index) {
    if (row.status !== status && !destinations(row, userId, lead).includes(status))
      return report("This workflow move is unavailable.");
    if (status === "In Progress" && !row.assignee)
      return report("Assign the task before starting work.");
    if (status === "Review" && !row.reviewer)
      return report("Choose a reviewer other than the assignee before submitting.");
    const reason =
      row.status !== status &&
      (row.status === "Done" || (row.status === "Review" && status === "In Progress"))
        ? window.prompt("Why does this need more work?")?.trim()
        : undefined;
    if (
      !reason &&
      ((row.status === "Done" && status !== "Done") ||
        (row.status === "Review" && status === "In Progress"))
    )
      return;
    const column = ordered(tasks, row, status, index);
    send({ action: "move", status, index, reason }, row, [
      ...tasks.filter((x) => x.status !== status && x._id !== row._id),
      ...column,
    ]);
  }
  const message = error && (
    <p className="text-sm text-destructive" role="alert">
      {error}
    </p>
  );
  const dialog = Boolean(t || selected === "new");
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{tasks.length} tasks</h2>
        {writable && (
          <Button
            disabled={busy}
            onClick={() => {
              report("");
              open("new");
            }}
          >
            New task
          </Button>
        )}
      </div>
      {!dialog && message}
      {board ? (
        <Board {...{ tasks, open, move, canDrag, name }} />
      ) : (
        <TaskList {...{ tasks, open, name }} />
      )}
      <Dialog
        open={dialog}
        onOpenChange={() => {
          open("");
          report("");
        }}
      >
        <DialogContent className="max-w-2xl space-y-4 text-sm wrap-anywhere">
          <DialogTitle className="pr-8 text-lg font-semibold">
            {t ? t.key + " · " + t.title : "New task"}
          </DialogTitle>
          {t && !project.archivedAt && <Favorite kind="task" id={t._id} track />}
          <DialogDescription>
            {t
              ? t.status + " · Reported by " + name(t.reporter) + " · Version " + t.version
              : "Tasks start in Backlog. Choose a separate reviewer before submitting for approval."}
          </DialogDescription>
          {message}
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            {t && writable && (
              <div className="flex flex-wrap gap-2">
                {destinations(t, userId, lead).map((s) => (
                  <Button key={s} variant="outline" onClick={() => move(t, s)}>
                    {t.status === "Done"
                      ? "Reopen"
                      : s === "Done"
                        ? "Approve"
                        : t.status === "Review"
                          ? "Request changes"
                          : "Move to " + s}
                  </Button>
                ))}
              </div>
            )}
            {t &&
              lead &&
              writable &&
              t.status === "Review" &&
              !eligible.some((m) => m.userId === t.reviewer) && (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send({ action: "reviewer", reviewer: e.currentTarget.elements.reviewer.value });
                  }}
                >
                  <select
                    name="reviewer"
                    aria-label="Replacement reviewer"
                    className={control}
                    required
                  >
                    {eligible
                      .filter((m) => m.userId !== t.assignee && m.userId !== t.reviewer)
                      .map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {name(m.userId)}
                        </option>
                      ))}
                  </select>
                  <Button type="submit">Replace reviewer</Button>
                </form>
              )}
            <TaskForm
              key={t ? t._id + t.version : "new"}
              {...{ t, send, name, eligible, userId, lead, tasks }}
              editable={
                writable &&
                (!t || ((lead || t.assignee === userId) && !["Review", "Done"].includes(t.status)))
              }
            />
            {t && (
              <>
                {tasks
                  .filter((x) => x.parent === t._id)
                  .map((x) => (
                    <Button key={x._id} variant="outline" onClick={() => open(x._id)}>
                      {x.key} · {x.title} · {x.status}
                    </Button>
                  ))}
                <h3 className="font-semibold">Comments</h3>
                {comments
                  .filter((c) => c.taskId === t._id)
                  .map((c) => (
                    <div className="rounded-lg bg-muted p-3" key={c._id}>
                      <strong>{name(c.author)}</strong>{" "}
                      {c.mentions.map((id) => "@" + name(id)).join(" ")}
                      <p className="whitespace-pre-wrap">{c.body}</p>
                    </div>
                  ))}
                {writable && (
                  <form
                    key={t.version}
                    className="grid gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      send({
                        action: "comment",
                        body: f.get("body"),
                        mentions: f.getAll("mentions"),
                      });
                    }}
                  >
                    <textarea
                      className={control}
                      name="body"
                      required
                      aria-label="Comment"
                      placeholder="Add a comment"
                      maxLength={4000}
                    />
                    <details>
                      <summary>Mention members</summary>
                      {members.map((m) => (
                        <label className="block" key={m.userId}>
                          <input type="checkbox" name="mentions" value={m.userId} /> @
                          {name(m.userId)}
                        </label>
                      ))}
                    </details>
                    <Button type="submit">Post comment</Button>
                  </form>
                )}
              </>
            )}
          </fieldset>
        </DialogContent>
      </Dialog>
    </div>
  );
}
