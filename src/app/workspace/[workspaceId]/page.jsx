import { redirect, notFound } from "next/navigation";
import { sessionUser } from "@/server/auth/options";
import { dashboard } from "@/features/workspaces/server/services/workspace.service";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import Console from "@/features/workspaces/components/Console";
export const dynamic = "force-dynamic";
export default async function TeamPage({ params }) {
  const user = await sessionUser();
  if (!user) redirect("/login");
  const { workspaceId } = await params;
  if (!id.safeParse(workspaceId).success) notFound();
  const data = await dashboard(workspaceId, user.id).catch((error) => {
    if (error.code === "NOT_FOUND") notFound();
    throw error;
  });
  return <Console data={data} key={workspaceId + ":" + data.space.revision} />;
}
