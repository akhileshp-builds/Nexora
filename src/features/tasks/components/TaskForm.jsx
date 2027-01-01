import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { types, priorities } from "../workflow";
import { control } from "./TaskList";
function RichText({ value }) {
  return (
    <p className="whitespace-pre-wrap">
      {value
        .split(/(\*\*[^*]+\*\*|_[^_]+_|\x60[^\x60]+\x60)/g)
        .map((s, i) =>
          i % 2 === 0 ? (
            s
          ) : s.startsWith("**") ? (
            <strong key={i}>{s.slice(2, -2)}</strong>
          ) : s.startsWith("_") ? (
            <em key={i}>{s.slice(1, -1)}</em>
          ) : (
            <code key={i}>{s.slice(1, -1)}</code>
          ),
        )}
    </p>
  );
}
export default function TaskForm({ t, send, name, eligible, userId, lead, tasks, editable }) {
  const [description, setDescription] = useState(t?.description || "");
  const [kind, setKind] = useState(t?.type || "Task");
  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (k) => data.get(k) || null;
    const fields = {
      title: get("title"),
      description,
      type: kind,
      priority: get("priority"),
      blocked: data.has("blocked"),
      assignee: get("assignee"),
      reviewer: get("reviewer"),
      start: get("start"),
      due: get("due"),
      reviewDate: get("reviewDate"),
      hours: get("hours") === null ? null : Number(get("hours")),
      labels: data
        .get("labels")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      attachments: data
        .get("attachments")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      parent: t ? t.parent : get("parent"),
      dependencies: data.getAll("dependencies"),
    };
    send({ action: t ? "edit" : "create", fields });
  }
  return (
    <form onSubmit={submit}>
      <fieldset
        disabled={!editable}
        className="grid min-w-0 gap-3 sm:grid-cols-2 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1"
      >
        <label className="sm:col-span-2">
          Task title
          <input
            className={control}
            name="title"
            required
            maxLength={180}
            defaultValue={t?.title}
          />
        </label>
        <label className="sm:col-span-2">
          Description · **bold**, _italic_, `code`
          <textarea
            className={control}
            rows={3}
            maxLength={16000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {description && (
          <div className="sm:col-span-2">
            <RichText value={description} />
          </div>
        )}
        <label>
          Type
          <select className={control} value={kind} onChange={(e) => setKind(e.target.value)}>
            {types
              .filter((x) => !t || Boolean(t.parent) === (x === "Subtask"))
              .map((x) => (
                <option key={x}>{x}</option>
              ))}
          </select>
        </label>
        <label>
          Priority
          <select className={control} name="priority" defaultValue={t?.priority || "Medium"}>
            {priorities.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {kind === "Subtask" && (
          <label>
            Parent
            <select
              required
              className={control}
              name="parent"
              disabled={!!t}
              defaultValue={t?.parent || ""}
            >
              <option value="">Select task</option>
              {tasks
                .filter((x) => !x.parent && (x.status !== "Done" || x._id === t?.parent))
                .map((x) => (
                  <option key={x._id} value={x._id}>
                    {x.key} · {x.title}
                  </option>
                ))}
            </select>
          </label>
        )}
        {["assignee", "reviewer"].map((k) => (
          <label key={k}>
            {k === "assignee" ? "Assignee" : "Reviewer"}
            <select className={control} name={k} defaultValue={t?.[k] || ""}>
              <option value="">Unassigned</option>
              {eligible
                .filter(
                  (m) => k === "reviewer" || lead || m.userId === userId || m.userId === t?.[k],
                )
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {name(m.userId)}
                  </option>
                ))}
            </select>
          </label>
        ))}
        {["start", "due"].map((k) => (
          <label key={k}>
            {k === "start" ? "Start date" : "Due date"}
            <input className={control} type="date" name={k} defaultValue={t?.[k] || ""} />
          </label>
        ))}
        <label>
          Review date (requires a reviewer)
          <input
            className={control}
            type="date"
            name="reviewDate"
            defaultValue={t?.reviewDate || ""}
          />
        </label>
        <label>
          Estimated hours
          <input
            className={control}
            type="number"
            min="0"
            step="any"
            name="hours"
            defaultValue={t?.hours}
          />
        </label>
        <label>
          Labels
          <input
            className={control}
            name="labels"
            placeholder="Comma separated"
            defaultValue={t?.labels.join(", ")}
          />
        </label>
        <label className="grid-cols-[auto_1fr]">
          <input type="checkbox" name="blocked" defaultChecked={t?.blocked} />
          Blocked
        </label>
        <details>
          <summary>Dependencies ({t?.dependencies.length || 0})</summary>
          {tasks
            .filter((x) => x !== t)
            .map((x) => (
              <label className="grid-cols-[auto_1fr]" key={x._id}>
                <input
                  type="checkbox"
                  name="dependencies"
                  value={x._id}
                  defaultChecked={t?.dependencies.includes(x._id)}
                />
                {x.key} · {x.title}
              </label>
            ))}
        </details>
        <label className="sm:col-span-2">
          Attachments · one HTTPS link per line
          <textarea
            className={control}
            name="attachments"
            defaultValue={t?.attachments.join("\n")}
          />
        </label>
        {t?.attachments.map((url, i) => (
          <a className="text-primary underline" key={i} href={url} target="_blank" rel="noreferrer">
            {url}
          </a>
        ))}
        {editable && (
          <Button type="submit" className="sm:col-span-2">
            {t ? "Save task" : "Create task"}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
