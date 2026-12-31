import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
import { sessionUser } from "@/server/auth/options";
import AccountActions from "@/features/identity/components/AccountActions";
import { Card } from "@/components/ui/Card";
import { listSpaces } from "@/features/workspaces/server/services/workspace.service";
import SpacePicker from "@/features/workspaces/components/SpacePicker";
export default async function Workspace() {
  const user = await sessionUser();
  if (!user) redirect("/login");
  const data = await listSpaces(user.id);
  return (
    <main className="mx-auto max-w-xl p-6">
      <Card className="space-y-6 p-6">
        <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
        <SpacePicker data={JSON.parse(JSON.stringify(data))} />
        <AccountActions />
      </Card>
    </main>
  );
}
