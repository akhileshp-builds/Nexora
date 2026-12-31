"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus, Users, Mail, ShieldCheck } from "lucide-react";
import { Dialog, DialogTitle, DialogDescription, DialogContent } from "@/components/ui/Dialog";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { roles, permissions, canManage } from "../permissions";
import { useWorkspace } from "./useWorkspace";
import AccessFields from "./AccessFields";
import ThemeSelector from "@/components/layout/ThemeSelector";
import Brand from "@/components/layout/Brand";
export default function Console({ data }) {
  const { actor, space, team, invitations, logs } = data;
  const [panel, setPanel] = useState(null);
  const [query, setQuery] = useState("");
  const { run, error, busy } = useWorkspace();
  const router = useRouter();
  const can = (key) => actor.permissions.includes(key);
  const member = panel?.member;
  const editable = member && canManage(actor, member);
  async function submit(command) {
    const result = await run(space._id, command);
    if (result === true) setPanel(null);
  }
  function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const role = fields.get("role");
    const access = {
      role,
      permissions: role === "owner" ? roles.owner : fields.getAll("permissions"),
    };
    submit(
      member
        ? { action: "edit", id: member._id, version: member.version, ...access }
        : { action: "invite", email: fields.get("email"), ...access },
    );
  }
  function act(item, action) {
    if (
      ["remove", "suspend", "cancel"].includes(action) &&
      !window.confirm("Confirm " + action + " for " + (item.email ?? item.emailKey) + "?")
    )
      return;
    submit({ action, id: item._id, version: item.version });
  }
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-6">
      <header className="flex flex-wrap items-center gap-5">
        <Brand />
        <Link href="/workspace" className="ml-auto text-sm underline">
          Workspaces
        </Link>
        <ThemeSelector />
      </header>
      <div className="flex flex-wrap items-center gap-4">
        <div className="mr-auto">
          <p className="text-sm capitalize text-primary">{actor.role} · Workspace</p>
          <h1 className="break-all text-3xl font-semibold">{space.name}</h1>
        </div>
        {can("rename") && (
          <Button variant="outline" onClick={() => setPanel({ rename: true })}>
            Rename
          </Button>
        )}
        {can("invite") && (
          <Button onClick={() => setPanel({ invite: true })}>
            <UserPlus size={18} />
            Invite member
          </Button>
        )}
      </div>
      {error && !panel && <p role="alert">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          [
            Users,
            can("directory") ? "Active members" : "My membership",
            team.filter((m) => m.status === "active").length,
          ],
          [
            Mail,
            "Pending invitations",
            invitations.filter((i) => Date.parse(i.expiresAt) > data.asOf).length,
          ],
          [ShieldCheck, "Suspended", team.filter((m) => m.status === "suspended").length],
        ].map(
          ([Icon, label, value], index) =>
            (index === 0 || can(index === 1 ? "invite" : "directory")) && (
              <Card key={label} className="p-5">
                <Icon className="mb-4 text-primary" />
                <strong className="block text-2xl">{value}</strong>
                {label}
              </Card>
            ),
        )}
      </div>
      <Card className="divide-y">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="font-semibold">{can("directory") ? "Team directory" : "My details"}</h2>
          {can("directory") && (
            <Input
              type="search"
              className="max-w-xs"
              placeholder="Search members"
              aria-label="Search members"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </div>
        {team
          .filter((m) => (m.name + " " + m.email).toLowerCase().includes(query.toLowerCase()))
          .map((m) => (
            <button
              className="flex w-full flex-wrap items-center gap-4 p-5 text-left hover:bg-muted"
              key={m._id}
              onClick={() => setPanel({ member: m })}
            >
              <span className="mr-auto grid break-all">
                <strong>{m.name}</strong>
                <span className="text-sm">{m.email}</span>
              </span>
              <span className="capitalize">{m.role}</span>
              <Badge variant={m.status === "active" ? "success" : "neutral"}>{m.status}</Badge>
            </button>
          ))}
      </Card>
      {can("invite") && (
        <Card className="divide-y">
          <h2 className="p-5 font-semibold">Invitations</h2>
          {!invitations.length && <p className="p-5">No pending invitations</p>}
          {invitations.map((i) => (
            <div key={i._id} className="flex flex-wrap items-center gap-3 p-5">
              <span className="mr-auto break-all">
                {i.emailKey} · {i.role} ·{" "}
                {Date.parse(i.expiresAt) <= data.asOf
                  ? "Expired"
                  : "Expires " + i.expiresAt.slice(0, 10) + " UTC"}
              </span>
              {canManage(actor, i) &&
                ["resend", "cancel"].map((action) => (
                  <Button
                    variant="outline"
                    className="capitalize"
                    key={action}
                    disabled={busy}
                    onClick={() => act(i, action)}
                  >
                    {action}
                  </Button>
                ))}
            </div>
          ))}
        </Card>
      )}
      {can("audit") && (
        <Card className="divide-y">
          <h2 className="p-5 font-semibold">Security audit</h2>
          {logs.map((log) => (
            <p className="break-words p-4 text-sm" key={log._id}>
              {log.createdAt.slice(0, 19).replace("T", " ")} UTC ·{" "}
              {team.find((m) => m.userId === log.actorId)?.name ?? log.actorId} · {log.event}{" "}
              {log.role} · {team.find((m) => m._id === log.targetId)?.email ?? log.targetId}
            </p>
          ))}
        </Card>
      )}
      <Dialog
        open={!!panel}
        onOpenChange={(open) => {
          if (!open) {
            setPanel(null);
            if (error) router.refresh();
          }
        }}
      >
        <DialogContent>
          <DialogTitle className="pr-8 text-xl font-semibold">
            {panel?.rename ? "Rename workspace" : member ? member.name : "Invite member"}
          </DialogTitle>
          <DialogDescription className="my-3 break-all text-sm">
            {member ? member.email : space.name}
          </DialogDescription>
          {panel?.rename ? (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit({
                  action: "rename",
                  name: e.currentTarget.workspace.value,
                  revision: space.revision,
                });
              }}
            >
              <Input
                aria-label="Workspace name"
                name="workspace"
                defaultValue={space.name}
                required
                maxLength={80}
              />
              <Button type="submit" disabled={busy}>
                Save name
              </Button>
            </form>
          ) : !member || (editable && can("edit")) ? (
            <form onSubmit={save} className="grid gap-4 text-sm">
              {!member && (
                <label>
                  Employee email
                  <Input type="email" name="email" required />
                </label>
              )}
              <AccessFields actor={actor} member={member} />
              <Button disabled={busy} type="submit">
                {member ? "Save access" : "Send invitation"}
              </Button>
            </form>
          ) : (
            <p>
              {member.role} · {member.permissions.map((key) => permissions[key]).join(", ")}
            </p>
          )}
          {editable && (
            <div className="mt-4 flex gap-2">
              {can("suspend") && (
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => act(member, member.status === "active" ? "suspend" : "restore")}
                >
                  {member.status === "active" ? "Suspend" : "Restore"}
                </Button>
              )}
              {can("remove") && (
                <Button disabled={busy} variant="outline" onClick={() => act(member, "remove")}>
                  Remove
                </Button>
              )}
            </div>
          )}
          {error && (
            <p className="mt-4 text-destructive" role="alert">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
