"use client";
import { request, finish, Timestamp } from "@/features/settings/components/Preferences";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/Dialog";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function useExit() {
  const [pending, set] = useState(null),
    [error, report] = useState(""),
    [busy, lock] = useState(false);
  async function run(all, force = false, checkout) {
    if (busy) return;
    lock(true);
    report("");
    try {
      if (checkout)
        await request(
          {
            action: "checkout",
            sessionId: checkout._id,
            version: checkout.version,
            requestId: crypto.randomUUID(),
            summary: checkout.summary,
          },
          "/api/v1/workspaces/" + checkout.workspaceId + "/time",
        );
      if (!force) {
        const { open } = await request();
        if (open.length) {
          set({ open, all });
          return;
        }
      }
      await request({ action: "logout", all });
      await finish();
    } catch (e) {
      report(e.message);
    } finally {
      lock(false);
    }
  }
  const dialog = (
    <Dialog
      open={!!pending || !!error}
      onOpenChange={(open) => {
        if (!busy && !open) {
          set(null);
          report("");
        }
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle>Sign out{pending?.all ? " from all devices" : ""}</DialogTitle>
        <DialogDescription>
          Signing out does not complete work sessions. Working timers keep running and paused
          sessions stay paused.
        </DialogDescription>
        {error && <p role="alert">{error}</p>}
        {pending?.open.map((row) => (
          <form
            className="grid gap-2 border-t pt-3"
            key={row._id}
            onSubmit={(e) => {
              e.preventDefault();
              run(pending.all, false, {
                ...row,
                summary: new FormData(e.currentTarget).get("summary"),
              });
            }}
          >
            <span>
              {row.workspaceName} · {row.state} since <Timestamp value={row.checkInAt} />
            </span>
            <textarea
              required
              maxLength={2000}
              className="rounded-lg border p-2"
              name="summary"
              aria-label="Work summary"
              placeholder="What did you work on?"
            />
            <Button disabled={busy} type="submit">
              Check out and continue signing out
            </Button>
          </form>
        ))}
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            set(null);
            report("");
          }}
        >
          Cancel
        </Button>
        {pending && (
          <Button variant="outline" disabled={busy} onClick={() => run(pending.all, true)}>
            Sign out without checkout
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
  return { run, dialog, busy };
}
export default function AccountActions() {
  const { run, dialog, busy } = useExit();
  return (
    <div className="flex flex-wrap gap-3">
      <Button disabled={busy} onClick={() => run(false)}>
        Sign out
      </Button>
      <Button disabled={busy} variant="outline" onClick={() => run(true)}>
        Sign out from all devices
      </Button>
      {dialog}
    </div>
  );
}
