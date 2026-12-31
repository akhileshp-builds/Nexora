"use client";
import Link from "next/link";
import { useState } from "react";
import { statuses, priorities } from "../workflow";
export const control = "rounded-lg bg-card border p-2 text-sm min-w-0";
export function Due({ task }) {
  const overdue =
    task.due && task.status !== "Done" && task.due < new Date().toISOString().slice(0, 10);
  return (
    <span className={overdue ? "text-destructive" : ""}>
      {overdue ? "Overdue · " : ""}
      {task.due || "No due date"}
    </span>
  );
}
export function TaskList({ tasks, projects = [], open, name }) {
  const [query, search] = useState(""),
    [status, filter] = useState(""),
    [priority, select] = useState(""),
    [sort, order] = useState("Default"),
    [table, toggle] = useState(false);
  const project = (t) => projects.find((p) => p._id === t.projectId)?.name;
  const rows = tasks.filter(
    (t) =>
      (!status || t.status === status) &&
      (!priority || t.priority === priority) &&
      [t.key, t.title, t.type, project(t), name?.(t.assignee), ...t.labels]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  if (sort === "Priority")
    rows.sort((a, b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority));
  if (sort === "Due date") rows.sort((a, b) => (a.due || "z").localeCompare(b.due || "z"));
  if (sort === "Title") rows.sort((a, b) => a.title.localeCompare(b.title));
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          className={control + " grow"}
          type="search"
          aria-label="Search tasks"
          placeholder="Find by key, title or label"
          onChange={(e) => search(e.target.value)}
        />
        {[
          ["All statuses", statuses, filter],
          ["All priorities", priorities, select],
          ["Default", ["Priority", "Due date", "Title"], order],
        ].map(([label, items, set]) => (
          <select
            key={label}
            className={control}
            aria-label={label === "Default" ? "Sort tasks" : label}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">{label}</option>
            {items.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        ))}
        <button className={control} onClick={() => toggle(!table)}>
          {table ? "List" : "Table"} view
        </button>
      </div>
      {!rows.length ? (
        <p className="p-6 text-center text-muted-foreground">No matching tasks</p>
      ) : (
        <div className="overflow-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            {table && (
              <thead className="bg-muted">
                <tr>
                  {["Task", "Status", "Priority", "Due"].map((h) => (
                    <th key={h} className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.map((t) => {
                const title = (
                  <>
                    {t.key} · {t.title}
                  </>
                );
                return (
                  <tr className="border-b last:border-0" key={t._id}>
                    <td className="p-3 wrap-anywhere">
                      <div className="font-semibold text-primary">
                        {open ? (
                          <button className="text-left" onClick={() => open(t._id)}>
                            {title}
                          </button>
                        ) : (
                          <Link href={"?view=projects&q=" + t.projectId + "&task=" + t._id}>
                            {title}
                          </Link>
                        )}
                      </div>
                      {project(t) || name?.(t.assignee)} {t.blocked && "· Blocked "}{" "}
                      {!table && (
                        <>
                          {" "}
                          · {t.status} · {t.priority} · <Due task={t} />
                        </>
                      )}
                    </td>
                    {table && (
                      <>
                        <td className="p-3">{t.status}</td>
                        <td className="p-3">{t.priority}</td>
                        <td className="p-3">
                          <Due task={t} />
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
