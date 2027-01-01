"use client";
import { useState, useEffect } from "react";
import { FileSpreadsheet, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { request, loadSheet } from "../client";
import { Favorite } from "@/features/discovery/components/Library";
import dynamic from "next/dynamic";
const Editor = dynamic(() => import("./Editor"), {
  loading: () => <p role="status">Loading spreadsheet…</p>,
});
import { field, Folders } from "./controls";
export default function Resources({
  workspaceId,
  projectId = null,
  initialSheet = "",
  initialFolder = "",
}) {
  const api = "/api/v1/workspaces/" + workspaceId + "/sheets";
  const url = api + "?" + (projectId ? "projectId=" + projectId : "");
  const [list, setList] = useState(null),
    [current, setCurrent] = useState(null),
    [opening, reopen] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [folder, setFolder] = useState(initialFolder),
    [archived, setArchived] = useState(false),
    [search, setSearch] = useState("");
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    request(url, null, signal)
      .then(async (data) => {
        if (signal.aborted) return;
        setList(data);
        if (initialSheet && data.sheets.some((s) => s._id === initialSheet && !s.archived)) {
          const item = await loadSheet(url, initialSheet, signal);
          if (!signal.aborted) setCurrent(item);
        }
      })
      .catch((e) => {
        if (!signal.aborted) setError(e.message);
      });
    return () => {
      controller.abort();
    };
  }, [url, initialSheet]);
  async function run(id, body) {
    setBusy(true);
    setError("");
    try {
      if (body) {
        const result = await request(api, { ...body, projectId });
        if (["create", "duplicate"].includes(body.action)) id = result.id;
      }
      const data = body || !list || !id || current ? await request(url) : list;
      const item = id ? await loadSheet(url, id) : null;
      setList(data);
      setCurrent(item);
      reopen((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const items = list?.sheets.filter(
    (r) =>
      r.archived === archived &&
      (!folder || r.folderId === folder) &&
      r.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section className="grid min-w-0 gap-4 text-sm">
      {error && <p role="alert">{error}</p>}
      {current ? (
        <Editor
          key={opening}
          api={api}
          item={current}
          folders={list.folders}
          back={() => run()}
          reload={() => run(current._id)}
        />
      ) : (
        <>
          <header className="flex items-center gap-3">
            <FileSpreadsheet className="text-primary" />
            <h1 className="text-xl font-semibold">
              {projectId ? "Project sheets" : "Workspace resources"}
            </h1>
          </header>
          {list?.write && (
            <form
              className="flex flex-wrap gap-2 rounded-[10px] border bg-card p-4"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(null, {
                  action: "create",
                  name: f.get("name"),
                  prototype: f.get("template") === "Prototype Registry",
                  folderId: folder || null,
                });
              }}
            >
              <input
                required
                maxLength={100}
                name="name"
                placeholder="Sheet name"
                aria-label="Sheet name"
                className={field}
              />
              <select name="template" aria-label="Template" className={field}>
                <option>Prototype Registry</option>
                <option>Blank link registry</option>
              </select>
              <Button disabled={busy} type="submit">
                <Plus size={16} />
                Create sheet
              </Button>
            </form>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              className={field}
              placeholder="Find sheets"
              aria-label="Find sheets"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Filter and create in folder"
              className={field}
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            >
              <option value="">All folders · create at root</option>
              <Folders folders={list?.folders ?? []} />
            </select>
            {folder && list?.folders.some((f) => f._id === folder) && (
              <Favorite kind="folder" id={folder} track />
            )}
            <Button variant="outline" onClick={() => setArchived(!archived)}>
              {archived ? "Active sheets" : "Archived sheets"}
            </Button>
          </div>
          {!list && !error && <p role="status">Loading sheets…</p>}
          {items?.length === 0 && (
            <p className="rounded-[10px] border p-6 text-muted-foreground">No matching sheets</p>
          )}
          {items?.map((r) => (
            <article
              className="flex flex-wrap items-center gap-2 rounded-[10px] border bg-card p-4"
              key={r._id}
            >
              <button
                disabled={busy}
                className="mr-auto text-left font-semibold break-all hover:underline"
                onClick={() => run(r._id)}
              >
                {r.name}
              </button>
              <span className="text-muted-foreground">
                {r.count} rows · {r.access} · v{r.version}
              </span>
              {r.manage &&
                (archived ? ["restore"] : ["duplicate", "archive"]).map((action) => (
                  <Button
                    key={action}
                    variant="outline"
                    className="capitalize"
                    disabled={busy}
                    onClick={() => run(null, { action, id: r._id, version: r.version })}
                  >
                    {action}
                  </Button>
                ))}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
