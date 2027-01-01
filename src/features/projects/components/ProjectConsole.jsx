"use client";
import { useSettings } from "@/features/settings/components/Preferences";
import dynamic from "next/dynamic";
const loading = () => <p role="status">Loading project view…</p>;
const Timeline = dynamic(() => import("@/features/planning/components/Timeline"), { loading });
const Sprints = dynamic(() => import("@/features/planning/components/Sprints"), { loading });
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/Dialog";

const selectClass = "w-full rounded-lg border bg-card p-3 text-sm";
const statuses = ["active", "planned", "on-hold", "completed"];
const tabs = [
  "Overview",
  "Task Board",
  "Task List",
  "Timeline",
  "Sprints",
  "Members",
  "Resources",
  "Project Chat",
  "Activity History",
];
function Select({ label, name, options, value }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <select className={selectClass} name={name} defaultValue={value}>
        {options.map((item) => (
          <option key={item.value ?? item} value={item.value ?? item}>
            {item.label ?? item}
          </option>
        ))}
      </select>
    </label>
  );
}
function ProjectFields({ project, folders = [], people }) {
  const { defaults } = useSettings();
  project = project ?? defaults ?? {};
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label>
        Project name
        <Input name="name" required maxLength={80} defaultValue={project.name} />
      </label>
      <label>
        Project key
        <Input name="key" required maxLength={80} defaultValue={project.key} />
      </label>
      <label className="sm:col-span-2">
        Description
        <textarea
          name="description"
          maxLength={4000}
          className={selectClass}
          rows={3}
          defaultValue={project.description}
        />
      </label>
      <label>
        Start date
        <Input type="date" name="startAt" defaultValue={project.startAt?.slice(0, 10)} />
      </label>
      <label>
        Expected completion
        <Input type="date" name="dueAt" defaultValue={project.dueAt?.slice(0, 10)} />
      </label>
      <Select
        label="Priority"
        name="priority"
        options={["low", "normal", "high", "urgent"]}
        value={project.priority ?? "normal"}
      />
      <Select label="Status" name="status" options={statuses} value={project.status ?? "active"} />
      <Select
        label="Visibility"
        name="visibility"
        options={["private", "workspace"]}
        value={project.visibility ?? "private"}
      />
      <Select
        label="Workspace folder"
        name="folderId"
        options={[
          { value: "", label: "Root" },
          ...folders.map((f) => ({ value: f._id, label: f.name })),
        ]}
        value={project.folderId ?? ""}
      />
      {people && (
        <Select
          label="Project manager"
          name="managerId"
          options={people.map((p) => ({ value: p.id, label: p.name }))}
          value={project.leadId}
        />
      )}
    </div>
  );
}
function folderPath(folder, folders) {
  const names = [folder.name];
  let parent = folder.parentId;
  const seen = new Set([folder._id]);
  while (parent && !seen.has(parent)) {
    seen.add(parent);
    const item = folders.find((f) => f._id === parent);
    if (!item) break;
    names.unshift(item.name);
    parent = item.parentId;
  }
  return names.join(" / ");
}
import { Discovery, Favorite } from "@/features/discovery/components/Library";
import Resources from "@/features/resources/components/Resources";
import ProjectChat from "@/features/chat/components/ProjectChat";
const TaskPanel = dynamic(() => import("@/features/tasks/components/TaskPanel"), { loading });
export default function ProjectConsole({
  initialTask,
  initialSection,
  initialSheet,
  initialFolder,
  workspaceId,
  projects,
  folders,
  detail,
  canCreate,
}) {
  const router = useRouter();
  const [panel, setPanel] = useState(null);
  const [tab, setTab] = useState(
    initialTask
      ? "Task List"
      : initialSheet || initialFolder
        ? "Resources"
        : initialSection || "Overview",
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const project = detail?.project;
  const lead = detail?.role === "lead";
  const editable = lead && !project?.archivedAt;
  const base = "/workspace/" + workspaceId + "?view=projects";
  async function run(command) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/workspaces/" + workspaceId + "/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Nexora": "1" },
        body: JSON.stringify(command),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error.message);
      setPanel(null);
      if (result.data.id) router.push(base + "&q=" + result.data.id);
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (panel.type === "folder") {
      run({
        action: "folder",
        projectId: project?._id ?? null,
        folderId: panel.item?._id ?? null,
        parentId: data.parentId || null,
        name: data.name,
      });
      return;
    }
    if (panel.type === "milestone") {
      run({
        action: "milestone",
        projectId: project._id,
        milestoneId: panel.item?._id ?? null,
        name: data.name,
        dueAt: data.dueAt,
        complete: data.complete === "on",
      });
      return;
    }
    if (panel.type === "member") {
      run({ action: "member", projectId: project._id, userId: data.userId, role: data.role });
      return;
    }
    for (const key of ["startAt", "dueAt", "folderId"]) data[key] = data[key] || null;
    run({
      ...data,
      action: project ? "edit" : "create",
      ...(project ? { projectId: project._id, version: project.version ?? 1 } : {}),
    });
  }
  const resourceFolders = detail?.folders ?? folders;
  const visible = projects
    .filter(
      (p) =>
        (p.name + " " + p.key).toLowerCase().includes(query.toLowerCase()) &&
        (filter === "all" ||
          (filter === "archived" && p.archivedAt) ||
          (!p.archivedAt && p.status === filter)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "due"
          ? (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999")
          : String(b.createdAt).localeCompare(String(a.createdAt)),
    );
  function open(type, item) {
    setError("");
    setPanel({ type, item });
  }
  const folderList = (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{project ? "Resource folders" : "Workspace folders"}</h2>
        {(project ? editable : canCreate) && (
          <Button variant="outline" onClick={() => open("folder")}>
            Add folder
          </Button>
        )}
      </div>
      {resourceFolders.length ? (
        resourceFolders.map((f) => (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t py-2"
            key={f._id}
          >
            <span className="break-all">{folderPath(f, resourceFolders)}</span>
            {!project?.archivedAt && <Favorite kind="folder" id={f._id} />}
            {(project ? editable : canCreate) && (
              <Button variant="outline" onClick={() => open("folder", f)}>
                Edit / move
              </Button>
            )}
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">No folders yet.</p>
      )}
    </Card>
  );
  return (
    <div className="space-y-5">
      {project ? (
        <>
          <Link href={base} className="text-sm text-primary underline">
            All projects
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="mr-auto break-all text-2xl font-semibold">{project.name}</h1>
            {!project.archivedAt && <Favorite kind="project" id={project._id} track />}
            {editable && <Button onClick={() => open("project")}>Edit project</Button>}
            {lead && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run({
                    action: project.archivedAt ? "restore" : "archive",
                    projectId: project._id,
                    version: project.version ?? 1,
                  })
                }
              >
                {project.archivedAt ? "Restore" : "Archive"}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2 border-b pb-3" aria-label="Project sections">
            {tabs.map((t) => (
              <Button
                key={t}
                variant={tab === t ? "primary" : "outline"}
                data-project-tab=""
                onClick={() => setTab(t)}
                aria-pressed={tab === t}
              >
                {t}
              </Button>
            ))}
          </div>
          {tab === "Overview" ? (
            <Card className="space-y-4 p-5">
              <p className="whitespace-pre-wrap break-words">
                {project.description || "No description"}
              </p>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                {[
                  ["Key", project.key],
                  ["Status", project.archivedAt ? "Archived" : project.status],
                  ["Priority", project.priority ?? "normal"],
                  ["Visibility", project.visibility ?? "private"],
                  ["Start", project.startAt?.slice(0, 10) ?? "—"],
                  ["Expected completion", project.dueAt?.slice(0, 10) ?? "—"],
                  [
                    "Manager",
                    detail.people.find((p) => p.id === project.leadId)?.name ?? "Unavailable",
                  ],
                  [
                    "Progress",
                    projects.find((p) => p._id === project._id)?.progress == null
                      ? "No tasks"
                      : projects.find((p) => p._id === project._id).progress + "%",
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-all font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          ) : tab === "Members" ? (
            <Card className="space-y-3 p-4">
              {editable && <Button onClick={() => open("member")}>Manage member</Button>}
              {detail.members.map((m) => (
                <div className="border-b p-2" key={m.userId}>
                  {detail.people.find((p) => p.id === m.userId)?.name ?? "Unavailable"} · {m.role} ·
                  Joined {m.joinedAt?.slice(0, 10)}
                </div>
              ))}
            </Card>
          ) : tab === "Sprints" ? (
            <Sprints {...{ detail, editable, busy, run }} />
          ) : tab === "Timeline" ? (
            <>
              <Timeline detail={detail} />
              <Card className="space-y-3 p-4">
                {editable && <Button onClick={() => open("milestone")}>Add milestone</Button>}
                {detail.milestones.length ? (
                  detail.milestones.map((m) => (
                    <div className="flex flex-wrap items-center gap-2 border-b p-2" key={m._id}>
                      <span className="mr-auto">
                        {m.name} · {m.dueAt.slice(0, 10)} · {m.completedAt ? "Complete" : "Pending"}
                      </span>
                      {editable && (
                        <Button variant="outline" onClick={() => open("milestone", m)}>
                          Edit
                        </Button>
                      )}
                    </div>
                  ))
                ) : (
                  <p>No milestones yet.</p>
                )}
              </Card>
            </>
          ) : tab === "Resources" ? (
            <div className="grid min-w-0 gap-4">
              {folderList}
              <Resources
                initialSheet={initialSheet}
                initialFolder={initialFolder}
                key={project._id + JSON.stringify(resourceFolders)}
                workspaceId={workspaceId}
                projectId={project._id}
              />
            </div>
          ) : tab === "Activity History" ? (
            <Discovery view="activity" projectId={project._id} />
          ) : tab === "Project Chat" ? (
            <ProjectChat projectId={project._id} />
          ) : (
            <TaskPanel
              key={tab}
              detail={detail}
              board={tab === "Task Board"}
              initialTask={initialTask}
            />
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold">Projects</h1>
            {canCreate && <Button onClick={() => open("project")}>Create Project</Button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              aria-label="Search projects"
              placeholder="Search projects"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Filter projects"
              className={selectClass}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {["all", ...statuses, "archived"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Sort projects"
              className={selectClass}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">Recently created</option>
              <option value="name">Name</option>
              <option value="due">Due date</option>
            </select>
          </div>
          <Card className="divide-y">
            {visible.length ? (
              visible.map((p) => (
                <Link key={p._id} href={base + "&q=" + p._id} className="block p-4 hover:bg-muted">
                  <strong>{p.name}</strong>
                  <p className="text-sm text-muted-foreground">
                    {p.key} · {p.archivedAt ? "Archived" : p.status} · {p.priority ?? "normal"}
                  </p>
                </Link>
              ))
            ) : (
              <p className="p-6">No matching projects.</p>
            )}
          </Card>
          {folderList}
        </>
      )}
      {!panel && error && <p role="alert">{error}</p>}
      <Dialog
        open={!!panel}
        onOpenChange={(open) => {
          if (!open) setPanel(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogTitle className="text-xl font-semibold">
            {panel?.type === "project"
              ? project
                ? "Edit project"
                : "Create Project"
              : panel?.type === "folder"
                ? "Folder"
                : panel?.type === "member"
                  ? "Manage member"
                  : "Milestone"}
          </DialogTitle>
          <DialogDescription className="my-3 text-sm">
            Save changes within this workspace.
          </DialogDescription>
          {panel && (
            <form
              key={panel.type + (panel.item?._id ?? "")}
              className="grid gap-4"
              onSubmit={submit}
            >
              {panel.type === "project" ? (
                <ProjectFields
                  project={project}
                  folders={folders}
                  people={project ? detail.people : undefined}
                />
              ) : panel.type === "folder" ? (
                <>
                  <label>
                    Folder name
                    <Input name="name" required maxLength={80} defaultValue={panel.item?.name} />
                  </label>
                  <Select
                    label="Parent folder"
                    name="parentId"
                    options={[
                      { value: "", label: "Root" },
                      ...resourceFolders
                        .filter((f) => f._id !== panel.item?._id)
                        .map((f) => ({ value: f._id, label: folderPath(f, resourceFolders) })),
                    ]}
                    value={panel.item?.parentId ?? ""}
                  />
                </>
              ) : panel.type === "member" ? (
                <>
                  <Select
                    label="Employee"
                    name="userId"
                    options={detail.people
                      .filter((p) => p.id !== project.leadId)
                      .map((p) => ({ value: p.id, label: p.name }))}
                  />
                  <Select
                    label="Access"
                    name="role"
                    options={["contributor", "viewer", "remove"]}
                  />
                </>
              ) : (
                <>
                  <label>
                    Milestone name
                    <Input name="name" required defaultValue={panel.item?.name} />
                  </label>
                  <label>
                    Due date
                    <Input
                      type="date"
                      name="dueAt"
                      required
                      defaultValue={panel.item?.dueAt.slice(0, 10)}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      name="complete"
                      defaultChecked={!!panel.item?.completedAt}
                    />{" "}
                    Completed
                  </label>
                </>
              )}
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
              <Button disabled={busy} type="submit">
                Save
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
