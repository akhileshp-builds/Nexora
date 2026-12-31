"use client";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useWorkspace } from "./useWorkspace";
export default function SpacePicker({ data }) {
  const { run, error, busy } = useWorkspace();
  return (
    <section className="grid gap-4">
      <h2 className="font-semibold">Workspaces</h2>
      {data.spaces.map((space) => (
        <Link
          className="rounded-lg border p-3 font-medium text-primary hover:bg-muted"
          key={space._id}
          href={"/workspace/" + space._id}
        >
          {space.name} →
        </Link>
      ))}
      {data.invites.map((item) => (
        <Button
          key={item._id}
          disabled={busy}
          onClick={() =>
            run(item.workspaceId, { action: "accept", id: item._id, version: item.version })
          }
        >
          Join {item.name} as {item.role}
        </Button>
      ))}
      {data.canCreate && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run("new", {
              action: "create",
              name: event.currentTarget.elements.namedItem("workspace").value,
            });
          }}
        >
          <label className="flex-1 text-sm">
            New workspace
            <Input name="workspace" required maxLength={80} />
          </label>
          <Button type="submit" disabled={busy}>
            Create
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
