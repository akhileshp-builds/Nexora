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
  const { view = "dashboard", q = "" } = await searchParams;
  const views = availableViews(data.actor);
  if (!views.includes(view)) notFound();
  const people = data.team.map(({ name, email, _id }) => ({ name, email, _id }));
  let content;
  if (view === "projects") {
    if (q && !id.safeParse(q).success) notFound();
    const detail = q
      ? await projectDetail(workspaceId, user.id, q).catch((error) => {
          if (error.code === "NOT_FOUND") notFound();
          throw error;
        })
      : null;
    content = (
      <ProjectConsole
        key={q || "projects"}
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
    <Shell
      key={workspaceId + user.id}
      name={user.name}
      actor={data.actor}
      space={data.space}
      views={views}
      view={view}
      people={people}
      projects={data.projects.filter((p) => !p.archivedAt)}
    >
      {content}
    </Shell>
  );
}
