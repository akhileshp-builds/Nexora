import Calendar from "@/features/planning/components/Calendar";
import Reports from "@/features/reports/components/Reports";
import { Discovery, LibraryProvider } from "@/features/discovery/components/Library";
import Resources from "@/features/resources/components/Resources";
import Notifications, {
  NotificationProvider,
} from "@/features/notifications/components/Notifications";
import { ChatProvider } from "@/features/chat/components/ChatProvider";
import Messages from "@/features/chat/components/Messages";
import RealtimeProvider from "@/features/realtime/client/RealtimeProvider";
import TimeTracking from "@/features/time/components/TimeTracking";
import { taskList } from "@/features/tasks/server/task.repository";
import { TaskList } from "@/features/tasks/components/TaskList";
import { redirect, notFound } from "next/navigation";
import { sessionUser } from "@/server/auth/options";
import { dashboard } from "@/features/workspaces/server/services/workspace.service";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import Console from "@/features/workspaces/components/Console";
import Shell from "@/features/dashboard/components/Shell";
import Overview from "@/features/dashboard/components/Overview";
import ProjectConsole from "@/features/projects/components/ProjectConsole";
import { projectDetail, workspaceFolders } from "@/features/projects/server/project.service";
import { canCreateProject } from "@/features/dashboard/navigation";
import { availableViews, sections } from "@/features/dashboard/navigation";
import { EmptyState } from "@/components/feedback/EmptyState";
import AccountActions from "@/features/identity/components/AccountActions";
import ThemeSelector from "@/components/layout/ThemeSelector";
export const dynamic = "force-dynamic";
export default async function WorkspacePage({ params, searchParams }) {
  const user = await sessionUser();
  if (!user) redirect("/login");
  const { workspaceId } = await params;
  if (!id.safeParse(workspaceId).success) notFound();
  const data = await dashboard(workspaceId, user.id).catch((error) => {
    if (error.code === "NOT_FOUND") notFound();
    throw error;
  });
  const {
    view = "dashboard",
    q = "",
    task = "",
    sheet = "",
    folder = "",
    section = "",
  } = await searchParams;
  const views = availableViews(data.actor);
  if (!views.includes(view)) notFound();
  const people = data.team.map(({ name, email, _id }) => ({ name, email, _id }));
  let content;
  const sheetId = id.safeParse(sheet).success ? sheet : "",
    folderId = id.safeParse(folder).success ? folder : "";
  const initialSection = ["Timeline", "Sprints"].includes(section) ? section : "";
  if (view === "calendar") content = <Calendar key={workspaceId} workspaceId={workspaceId} />;
  else if (view === "reports")
    content = (
      <Reports
        key={workspaceId + user.id}
        workspaceId={workspaceId}
        userId={user.id}
        admin={["admin", "owner"].includes(data.actor.role)}
      />
    );
  else if (["starred", "recents", "activity"].includes(view))
    content = <Discovery view={view} key={view} />;
  else if (view === "resources")
    content = (
      <Resources
        key={sheetId + folderId}
        initialSheet={sheetId}
        initialFolder={folderId}
        workspaceId={workspaceId}
      />
    );
  else if (view === "notifications") content = <Notifications full />;
  else if (view === "messages")
    content = <Messages initial={typeof q === "string" ? q : ""} key={q} />;
  else if (view === "time")
    content = (
      <TimeTracking
        key={workspaceId}
        workspaceId={workspaceId}
        projects={data.projects.map(({ _id, name, archivedAt }) => ({ _id, name, archivedAt }))}
        tasks={await taskList(workspaceId, data.projects)}
        team={data.team.map((m) => ({ id: m.userId, name: m.name }))}
        admin={["admin", "owner"].includes(data.actor.role)}
        userId={user.id}
      />
    );
  else if (view === "tasks" || view === "work")
    content = (
      <section className="grid gap-4">
        <h1 className="text-2xl font-semibold">{sections[view]}</h1>
        <TaskList
          projects={data.projects}
          tasks={await taskList(workspaceId, data.projects, view === "work" ? user.id : null)}
        />
      </section>
    );
  else if (view === "projects") {
    if (q && !id.safeParse(q).success) notFound();
    const detail = q
      ? await projectDetail(workspaceId, user.id, q).catch((error) => {
          if (error.code === "NOT_FOUND") notFound();
          throw error;
        })
      : null;
    content = (
      <ProjectConsole
        initialSection={initialSection}
        initialTask={task}
        initialSheet={sheetId}
        initialFolder={folderId}
        key={q + task + sheetId + folderId + initialSection || "projects"}
        workspaceId={workspaceId}
        projects={data.projects}
        folders={await workspaceFolders(workspaceId, user.id)}
        detail={detail}
        canCreate={canCreateProject(data.actor)}
      />
    );
  } else if (view === "dashboard")
    content = (
      <Overview
        data={{
          ...data,
          projects: data.projects.filter((p) => !p.archivedAt && p.status === "active"),
        }}
        name={user.name}
      />
    );
  else if (view === "team" || view === "admin")
    content = (
      <Console
        data={data}
        initialQuery={people.find((person) => person._id === q)?.email ?? ""}
        key={view + ":" + data.space.revision + ":" + q}
      />
    );
  else if (view === "settings")
    content = (
      <section className="grid gap-5">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <div className="flex items-center gap-4">
          Appearance <ThemeSelector />
        </div>
        <AccountActions />
      </section>
    );
  else content = <EmptyState title={sections[view]} description="This feature is coming soon." />;
  return (
    <RealtimeProvider
      key={workspaceId + user.id}
      workspaceId={workspaceId}
      enabled={Boolean(process.env.ABLY_API_KEY)}
    >
      <ChatProvider
        projects={data.projects
          .filter((p) => !p.archivedAt)
          .map(({ _id, name }) => ({ _id, name }))}
        workspaceId={workspaceId}
        userId={user.id}
      >
        <NotificationProvider>
          <LibraryProvider view={view} workspaceId={workspaceId}>
            <Shell
              key={workspaceId + user.id}
              name={user.name}
              actor={data.actor}
              space={data.space}
              views={views}
              view={view}
            >
              {content}
            </Shell>
          </LibraryProvider>
        </NotificationProvider>
      </ChatProvider>
    </RealtimeProvider>
  );
}
