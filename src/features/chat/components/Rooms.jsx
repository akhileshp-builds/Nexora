"use client";
import { useState } from "react";
import Image from "next/image";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useChat } from "./ChatProvider";

const field = "w-full rounded-lg border bg-card p-2";
export async function uploadFile(url, conversationId, file, purpose = "attachment") {
  const params = new URLSearchParams({ conversationId, name: file.name, purpose });
  const res = await fetch(url + "/files?" + params, {
    method: "POST",
    body: file,
    headers: { "x-nexora": "1", "Content-Type": file.type },
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error.message);
  return result.data;
}
export function RoomDialog({ room, select }) {
  const { contacts, post, url, userId, load } = useChat();
  const [open, show] = useState(false),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  const create = !room,
    group = room?.kind === "group",
    owner = room?.role === "owner";
  const manage = group && (owner || room.role === "admin");
  const eligible = contacts.filter((r) => !r.kind && !room?.people.some((p) => p.id === r.peerId));
  async function act(action, data = {}, image) {
    report("");
    wait(true);
    try {
      if (image?.size) data.image = (await uploadFile(url, room.id, image, "image")).id;
      const result = await post({
        action,
        ...data,
        ...(room ? { conversationId: room.id, version: room.version } : {}),
      });
      await load();
      if (create) {
        select(result.id);
        show(false);
      }
      if (action === "leave" || action === "profile") show(false);
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          report("");
          show(true);
        }}
      >
        {create ? "New group" : "Members (" + room.people.length + ")"}
      </Button>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="space-y-3 text-sm">
          <DialogTitle className="pr-8 text-lg font-semibold">
            {create ? "New group" : room.name}
          </DialogTitle>
          <DialogDescription>
            {room?.kind === "project"
              ? "Membership follows project assignments."
              : "Members see messages sent after they join. Removal ends access immediately."}
          </DialogDescription>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            {create || manage ? (
              <form
                key={room?.version}
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const data = { name: f.get("name"), description: f.get("description") };
                  if (create) {
                    data.members = f.getAll("members");
                    if (!data.members.length) return report("Choose at least one contact.");
                  }
                  act(create ? "group" : "profile", data, f.get("image"));
                }}
              >
                <label>
                  Group name
                  <input
                    className={field}
                    name="name"
                    required
                    maxLength={90}
                    defaultValue={room?.name}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    name="description"
                    className={field}
                    defaultValue={room?.description}
                    maxLength={600}
                  />
                </label>
                {create ? (
                  <div>
                    <strong>Accepted contacts</strong>
                    {eligible.length ? (
                      eligible.map((r) => (
                        <label className="block py-1" key={r.id}>
                          <input type="checkbox" name="members" value={r.peerId} /> {r.name}
                        </label>
                      ))
                    ) : (
                      <p>Add a contact first.</p>
                    )}
                  </div>
                ) : (
                  <label>
                    Group image · PNG or JPEG up to 1 MiB
                    <input
                      className={field}
                      type="file"
                      name="image"
                      accept="image/png,image/jpeg"
                    />
                  </label>
                )}
                <Button type="submit">{create ? "Create group" : "Save group"}</Button>
              </form>
            ) : (
              <p>{room.description}</p>
            )}
            {manage && room.image && (
              <Button
                variant="outline"
                onClick={() =>
                  act("profile", { name: room.name, description: room.description, image: null })
                }
              >
                Remove image
              </Button>
            )}
            {manage && eligible.length > 0 && (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act("add", { userId: new FormData(e.currentTarget).get("target") });
                }}
              >
                <select className={field} aria-label="Add contact to group" name="target">
                  {eligible.map((r) => (
                    <option key={r.id} value={r.peerId}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <Button type="submit">Add</Button>
              </form>
            )}
            {room?.people.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 border-t py-2">
                <span className="mr-auto wrap-anywhere">
                  {p.name} · {p.role}
                </span>
                {manage && p.id !== userId && p.role !== "owner" && (
                  <>
                    {owner && (
                      <>
                        <button
                          className="text-primary"
                          onClick={() =>
                            act(p.role === "admin" ? "demote" : "promote", { userId: p.id })
                          }
                        >
                          {p.role === "admin" ? "Demote" : "Make admin"}
                        </button>
                        <button
                          disabled={!p.active}
                          onClick={() => {
                            if (window.confirm("Transfer ownership to " + p.name + "?"))
                              act("transfer", { userId: p.id });
                          }}
                        >
                          Transfer
                        </button>
                      </>
                    )}
                    {(owner || p.role === "member") && (
                      <button
                        className="text-destructive"
                        onClick={() => {
                          if (window.confirm("Remove " + p.name + "?"))
                            act("kick", { userId: p.id });
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
            {group &&
              (owner ? (
                <p>Transfer ownership before leaving.</p>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    if (window.confirm("Leave and lose access to this history?")) act("leave");
                  }}
                >
                  Leave group
                </Button>
              ))}
          </fieldset>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function Avatar({ room }) {
  const { url } = useChat();
  return room.image && room.imageStatus === "clean" ? (
    <Image
      loading="lazy"
      unoptimized
      src={url + "/files?id=" + room.image}
      alt=""
      width={36}
      height={36}
      className="size-9 rounded-full object-cover"
    />
  ) : null;
}
export function Convert({ row, message }) {
  const { projects, post } = useChat();
  const [open, show] = useState(false),
    [info, tell] = useState(""),
    [busy, wait] = useState(false);
  return (
    <>
      <button
        onClick={() => {
          show(true);
          tell("");
        }}
      >
        Create task
      </button>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="space-y-3 text-sm">
          <DialogTitle className="text-lg font-semibold">Create task from message</DialogTitle>
          <DialogDescription>
            The project will receive a copy of the message text. Files and replies stay in this
            chat.
          </DialogDescription>
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              wait(true);
              try {
                const result = await post({
                  action: "convert",
                  conversationId: row.id,
                  seq: message.seq,
                  version: message.version,
                  title: f.get("title"),
                  projectId: f.get("project"),
                });
                tell("Created " + result.key);
              } catch (err) {
                tell(err.message);
              } finally {
                wait(false);
              }
            }}
          >
            <label>
              Destination project
              <select className={field} name="project" required>
                <option value="">Select project</option>
                {projects
                  .filter((p) => !row.projectId || p._id === row.projectId)
                  .map((p) => (
                    <option value={p._id} key={p._id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Task title
              <input
                name="title"
                required
                className={field}
                defaultValue={message.body.slice(0, 180)}
                maxLength={180}
              />
            </label>
            {info && <p role="status">{info}</p>}
            <Button type="submit" disabled={busy || info.startsWith("Created ")}>
              Create in backlog
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function TextLinks({ body }) {
  return body.split(/(https:\/\/[^\s<>"']+)/gi).map((part, i) =>
    i % 2 && URL.canParse(part) ? (
      <a
        className="text-primary underline"
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}
