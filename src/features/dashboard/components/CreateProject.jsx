"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import { useWorkspace } from "@/features/workspaces/components/useWorkspace";
export default function CreateProject({ workspaceId }) {
  const [open, setOpen] = useState(false);
  const { run, busy, error } = useWorkspace();
  async function submit(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    if (await run(workspaceId, { action: "project", name })) setOpen(false);
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus size={18} />
          Create Project
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="text-xl font-semibold">Create Project</DialogTitle>
        <DialogDescription className="my-3 text-sm">You’ll be the project lead.</DialogDescription>
        <form onSubmit={submit} className="grid gap-4">
          <label>
            Project name
            <Input name="name" maxLength={80} required pattern=".*\S.*" />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>
            Create
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
