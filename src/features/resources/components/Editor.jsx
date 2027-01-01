import { Timestamp } from "@/features/settings/components/Preferences";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { sheet, types } from "../schemas/sheet.schema";
import { request } from "../client";
import { delimited, excel, importFile } from "../exchange";
import { field, Folders } from "./controls";
import { Favorite, ResourceLink } from "@/features/discovery/components/Library";
import Grid from "./Grid";
export default function Editor({ api, item, folders, back, reload }) {
  const { name, folderId, access, columns, attachments, rows } = item;
  const [draft, setDraft] = useState({ name, folderId, access, columns, attachments, rows });
  const [saved, setSaved] = useState(draft),
    [version, setVersion] = useState(item.version),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const dirty = draft !== saved;
  function update(patch) {
    setDraft((prev) => ({ ...prev, ...patch }));
    setNotice("");
    setError("");
  }
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = true;
    }
    function guard(event) {
      if (
        event.target.closest('a[href]:not([target="_blank"]),[data-project-tab]') &&
        !confirm("Leave with unsaved sheet changes?")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty]);
  useEffect(() => {
    if (!dirty || saving || error) return;
    const timer = setTimeout(async () => {
      const result = sheet.safeParse(draft);
      if (!result.success) return setError(result.error.issues[0].message);
      setSaving(true);
      try {
        const reply = await request(api, {
          action: "save",
          projectId: item.projectId,
          id: item._id,
          version,
          sheet: result.data,
        });
        setDraft((current) => (current === draft ? result.data : current));
        setVersion(reply.version);
        setSaved(result.data);
      } catch (e) {
        setError(e.message);
      } finally {
        setSaving(false);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [dirty, draft, saving, error, api, item, version]);
  function changeColumn(i, remove = false) {
    const next = [...draft.columns],
      values = draft.rows.map((r) => [...r]);
    if (remove) {
      if (!confirm("Remove this column and its values?")) return;
      next.splice(i, 1);
      values.forEach((r) => r.splice(i, 1));
    } else if (i === next.length) {
      next.push({ name: "Field " + (i + 1), type: "text", options: [] });
      values.forEach((r) => r.push(""));
    } else {
      const col = next.splice(i, 1)[0];
      next.splice(i - 1, 0, col);
      values.forEach((r) => r.splice(i - 1, 0, r.splice(i, 1)[0]));
    }
    update({ columns: next, rows: values });
  }
  async function download(format) {
    try {
      const matrix = [draft.columns.map((c) => c.name), ...draft.rows];
      const blob =
        format === "csv"
          ? new Blob([delimited(matrix)], { type: "text/csv;charset=utf-8" })
          : await excel(matrix);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "resources." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (e) {
      setNotice(e.message);
    }
  }
  return (
    <>
      <header className="flex flex-wrap items-center gap-2">
        {!item.archived && <Favorite kind="sheet" id={item._id} track />}
        <Button variant="outline" onClick={back} disabled={dirty}>
          All sheets
        </Button>
        <input
          aria-label="Rename sheet"
          className={field + " flex-1 font-semibold"}
          disabled={!item.manage || !item.edit}
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        <span role="status" className="text-muted-foreground">
          {error
            ? "Unsaved"
            : saving
              ? "Saving…"
              : dirty
                ? "Pending changes"
                : item.edit
                  ? "Saved · v" + version
                  : "Read only"}
        </span>
        <Button
          variant="outline"
          disabled={saving}
          onClick={() => {
            if (!dirty || confirm("Discard unsaved edits and reload?")) reload();
          }}
        >
          Reload
        </Button>
      </header>
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="underline" onClick={() => setError("")}>
            Retry
          </button>
        </p>
      )}
      {notice && <p role="alert">{notice}</p>}
      {item.manage && item.edit && (
        <details className="rounded-[10px] border bg-card p-3">
          <summary>Columns, folder and permissions</summary>
          <div className="my-3 flex flex-wrap gap-2">
            <select
              className={field}
              aria-label="Sheet access"
              value={draft.access}
              onChange={(e) => update({ access: e.target.value })}
            >
              <option value="shared">Shared · eligible editors</option>
              <option value="readonly">Others can view</option>
              <option value="private">Creator and scope managers only</option>
            </select>
            <select
              className={field}
              aria-label="Sheet folder"
              value={draft.folderId ?? ""}
              onChange={(e) => update({ folderId: e.target.value || null })}
            >
              <option value="">Root</option>
              <Folders folders={folders} />
            </select>
          </div>
          {draft.columns.map((c, i) => {
            function patch(data) {
              update({ columns: draft.columns.map((v, j) => (i === j ? { ...v, ...data } : v)) });
            }
            return (
              <div className="mb-2 flex flex-wrap gap-2" key={i}>
                <input
                  aria-label={"Column " + (i + 1)}
                  className={field}
                  value={c.name}
                  onChange={(e) => patch({ name: e.target.value })}
                />
                <select
                  aria-label={"Field type " + (i + 1)}
                  className={field}
                  value={c.type}
                  onChange={(e) =>
                    patch({
                      type: e.target.value,
                      options: ["status", "dropdown"].includes(e.target.value)
                        ? ["New", "Active", "Done"]
                        : [],
                    })
                  }
                >
                  {types.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                {["dropdown", "status"].includes(c.type) && (
                  <input
                    className={field}
                    aria-label={"Comma-separated choices " + (i + 1)}
                    value={c.options.join(",")}
                    onChange={(e) => patch({ options: e.target.value.split(",") })}
                  />
                )}
                <button disabled={!i} onClick={() => changeColumn(i)}>
                  Move left
                </button>
                <button disabled={draft.columns.length === 1} onClick={() => changeColumn(i, true)}>
                  Remove
                </button>
              </div>
            );
          })}
          <Button
            disabled={draft.columns.length >= 24}
            onClick={() => changeColumn(draft.columns.length)}
          >
            Add column
          </Button>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {["csv", "xlsx"].map((f) => (
          <Button key={f} variant="outline" onClick={() => download(f)}>
            Export {f.toUpperCase()}
          </Button>
        ))}
        {item.edit && (
          <label className="cursor-pointer rounded-lg border p-3">
            Import CSV / XLSX
            <input
              type="file"
              className="block max-w-48"
              accept=".csv,.xlsx"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const incoming = await importFile(file, draft.columns);
                  const check = sheet.safeParse({ ...draft, rows: [...draft.rows, ...incoming] });
                  if (!check.success) throw Error(check.error.issues[0].message);
                  setDraft((prev) => {
                    if (prev.columns !== draft.columns) return prev;
                    return { ...prev, rows: [...prev.rows, ...incoming] };
                  });
                  setError("");
                  setNotice("");
                } catch (e) {
                  setNotice(e.message);
                }
              }}
            />
          </label>
        )}
      </div>
      <Grid
        sheetId={!item.archived && !dirty ? item._id : null}
        draft={draft}
        update={update}
        editable={item.edit}
        notify={setNotice}
      />
      <details className="rounded-[10px] border bg-card p-3">
        <summary>Attachments ({draft.attachments.length})</summary>
        {draft.attachments.map((link, i) => (
          <div key={i} className="flex gap-2 py-2">
            <ResourceLink id={item._id} link={link} className="break-all text-primary underline">
              {link}
            </ResourceLink>
            {!dirty && !item.archived && <Favorite kind="resource" id={item._id} link={link} />}
            {item.edit && (
              <button
                onClick={() => update({ attachments: draft.attachments.filter((_, j) => j !== i) })}
              >
                Detach
              </button>
            )}
          </div>
        ))}
        {item.edit && (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const url = new FormData(e.currentTarget).get("link");
              update({ attachments: [...draft.attachments, url] });
              e.currentTarget.reset();
            }}
          >
            <input
              className={field}
              required
              type="url"
              pattern="https://.+"
              name="link"
              placeholder="HTTPS file link"
              aria-label="HTTPS file link"
            />
            <Button type="submit" disabled={draft.attachments.length >= 12}>
              Attach link
            </Button>
          </form>
        )}
      </details>
      <details>
        <summary>Recent revisions at opening · reload to refresh</summary>
        {item.history.map((r) => (
          <p key={r.version}>
            v{r.version} · {r.action} · {r.count} rows · {<Timestamp value={r.createdAt} />} ·{" "}
            {r.actor}
          </p>
        ))}
      </details>
    </>
  );
}
