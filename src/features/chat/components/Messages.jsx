"use client";
import { useState } from "react";
import { Search, UserPlus, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/Dialog";
import { states, Summary, useChat } from "./ChatProvider";
import { RoomDialog } from "./Rooms";
import Thread from "./Thread";
export default function Messages({ initial }) {
  const { rows: all, contacts, error, load, post, status, change } = useChat();
  const [selected, select] = useState(initial),
    [query, search] = useState(""),
    [panel, show] = useState(false),
    [notice, tell] = useState(""),
    [busy, setBusy] = useState(false);
  const rows = all.filter((r) => !r.kind);
  const current = contacts.find((r) => r.id === selected);
  const requests = rows.filter((r) => r.state !== "accepted");
  async function act(body) {
    setBusy(true);
    tell("");
    try {
      await post(body);
      await load();
      if (body.action === "request") tell("If eligible, the recipient will receive a request.");
      if (body.action === "accept") {
        select(body.conversationId);
        show(false);
      }
    } catch (e) {
      tell(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="min-w-0 space-y-4 text-sm">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Messages</h1>
        <select
          className="rounded-lg border bg-card p-2 capitalize"
          aria-label="My availability"
          value={status}
          onChange={(e) => change(e.target.value)}
        >
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <RoomDialog select={select} />
        <Button
          onClick={() => {
            tell("");
            show(true);
          }}
        >
          <UserPlus size={16} />
          Contacts{requests.length ? " (" + requests.length + ")" : ""}
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      <Card className="grid min-w-0 overflow-hidden lg:grid-cols-[minmax(12rem,30%)_minmax(0,1fr)]">
        <aside className={(current ? "hidden lg:block " : "") + "min-w-0 border-r p-3"}>
          <label className="mb-3 flex items-center gap-2 rounded-lg border bg-background px-3">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search conversations"
              placeholder="Search conversations"
              className="min-w-0 flex-1 py-3"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="max-h-[65dvh] overflow-auto">
            {contacts
              .filter((r) =>
                [r.name, r.latest?.body].join(" ").toLowerCase().includes(query.toLowerCase()),
              )
              .map((r) => (
                <button
                  key={r.id}
                  aria-pressed={r.id === selected}
                  className="block w-full rounded-lg px-2 hover:bg-muted aria-pressed:bg-accent"
                  onClick={() => select(r.id)}
                >
                  <Summary row={r} />
                </button>
              ))}
            {!contacts.length && (
              <p className="p-3 text-muted-foreground">Add a contact by email to get started.</p>
            )}
          </div>
        </aside>
        {current ? (
          <Thread key={current.id} row={current} back={() => select("")} />
        ) : (
          <div className="hidden min-h-96 place-content-center justify-items-center gap-3 lg:grid">
            <MessagesSquare className="text-primary" />
            <p>Select a conversation</p>
          </div>
        )}
      </Card>
      <Dialog open={panel} onOpenChange={show}>
        <DialogContent className="space-y-4 text-sm">
          <DialogTitle className="text-lg font-semibold">Contacts</DialogTitle>
          <DialogDescription>
            Invite a workspace member using their exact email address.
          </DialogDescription>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              act({ action: "request", email: new FormData(e.currentTarget).get("email") });
              e.currentTarget.reset();
            }}
          >
            <Input
              className="min-w-0 flex-1"
              type="email"
              name="email"
              required
              aria-label="Contact email"
              placeholder="name@example.com"
              autoComplete="off"
            />
            <Button type="submit" disabled={busy}>
              Send request
            </Button>
          </form>
          {notice && <p role="status">{notice}</p>}
          {["incoming", "outgoing", "accepted"].map((state) => (
            <section key={state}>
              <h3 className="mb-1 font-semibold capitalize">{state}</h3>
              {!rows.some((r) => r.state === state) && (
                <p className="text-muted-foreground">None</p>
              )}
              {rows
                .filter((r) => r.state === state)
                .map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-2 border-t py-2">
                    <span className="mr-auto wrap-anywhere">{r.name}</span>
                    {{ incoming: ["accept", "reject"], outgoing: ["cancel"], accepted: ["remove"] }[
                      state
                    ].map((action) => (
                      <Button
                        key={action}
                        variant="outline"
                        className="capitalize"
                        disabled={busy}
                        onClick={() => {
                          if (
                            action === "remove" &&
                            !window.confirm(
                              "Remove this contact? Both people will lose access to this conversation.",
                            )
                          )
                            return;
                          act({ action, conversationId: r.id, version: r.version });
                        }}
                      >
                        {action}
                      </Button>
                    ))}
                  </div>
                ))}
            </section>
          ))}
        </DialogContent>
      </Dialog>
    </section>
  );
}
