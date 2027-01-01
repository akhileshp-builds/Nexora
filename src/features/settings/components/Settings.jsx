"use client";
import { useState } from "react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import AccountActions from "@/features/identity/components/AccountActions";
import { NotificationPreferences } from "@/features/notifications/components/Notifications";
import { request, finish, useSettings, Timestamp } from "./Preferences";

function Select({ label, name, options, value }) {
  return (
    <label>
      {label}
      <select
        className="block w-full rounded-lg border bg-card p-2"
        name={name}
        defaultValue={value}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function Picture({ label, name, value }) {
  const [src, set] = useState(value),
    [error, report] = useState("");
  return (
    <div className="grid gap-2">
      {src && <Image src={src} alt={label} width={60} height={60} className="rounded-lg" />}
      <input type="hidden" name={name} value={src} />
      <label>
        {label} · PNG, JPEG or WebP up to 5 MB
        <Input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            try {
              if (f.size > 5242880 || !["image/png", "image/jpeg", "image/webp"].includes(f.type))
                throw Error();
              const bitmap = await createImageBitmap(f);
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 160;
              const size = Math.min(bitmap.width, bitmap.height);
              canvas
                .getContext("2d")
                .drawImage(
                  bitmap,
                  (bitmap.width - size) / 2,
                  (bitmap.height - size) / 2,
                  size,
                  size,
                  0,
                  0,
                  160,
                  160,
                );
              bitmap.close();
              set(canvas.toDataURL("image/jpeg", 0.9));
              report("");
            } catch {
              report("Choose a supported image under 5 MB.");
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {src && (
        <Button variant="outline" type="button" onClick={() => set("")}>
          Remove image
        </Button>
      )}
    </div>
  );
}
function Save({ children, label, build }) {
  const { reload } = useSettings();
  const router = useRouter();
  const [message, show] = useState(""),
    [busy, lock] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const payload = build(Object.fromEntries(new FormData(form)));
        lock(true);
        show("Saving…");
        try {
          await request(payload);
          if (["confirm", "password"].includes(payload.action)) return await finish();
          if (payload.action === "email") form.reset();
          show(payload.action === "email" ? "Check the new inbox for a code." : "Saved");
          await reload();
          router.refresh();
        } catch (e) {
          show(e.message);
        } finally {
          lock(false);
        }
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={busy} type="submit">
          {label}
        </Button>
        <span role="status">{message}</span>
      </div>
    </form>
  );
}
const privacy = {
  presence: "Show online presence",
  lastSeen: "Share last seen when presence is visible",
  typing: "Send typing indicators",
  receipts: "Share read receipts",
};
const grid = "grid gap-4 md:grid-cols-2";
const panel = "grid min-w-0 gap-4 p-5 text-sm";
function Personal({ profile }) {
  const { theme } = useTheme();
  const p = profile.preferences;
  const zone = p.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Card className={panel}>
      <h2 className="text-lg font-semibold">Personal profile</h2>
      <Save
        label="Save profile"
        build={({ displayName, department, designation, image, ...preferences }) => ({
          action: "profile",
          version: profile.version,
          displayName,
          department,
          designation,
          image,
          preferences: {
            ...preferences,
            ...Object.fromEntries(Object.keys(privacy).map((k) => [k, !!preferences[k]])),
          },
        })}
      >
        <div key={profile.version} className="grid gap-4">
          <Picture label="Profile image" name="image" value={profile.image} />
          <div className={grid}>
            {Object.entries({
              displayName: "Profile name",
              designation: "Designation",
              department: "Department",
            }).map(([key, label]) => (
              <label key={key}>
                {label}
                <Input
                  name={key}
                  required={key === "displayName"}
                  maxLength={key === "displayName" ? 120 : 100}
                  defaultValue={profile[key]}
                />
              </label>
            ))}
          </div>
          <h3 className="font-semibold">Appearance and region</h3>
          <div className={grid}>
            <Select
              name="theme"
              label="Theme"
              options={["system", "light", "dark"]}
              value={p.theme || theme}
            />
            <Select
              name="navigation"
              label="Sidebar"
              options={["expanded", "compact"]}
              value={p.navigation}
            />
            <Select name="inbox" label="Right panel" options={["open", "closed"]} value={p.inbox} />
            <Select
              name="timezone"
              label="Timezone"
              options={[...new Set([zone, "UTC", ...Intl.supportedValuesOf("timeZone")])]}
              value={zone}
            />
            <Select
              name="dateFormat"
              label="Date format"
              options={["yyyy-MM-dd", "dd/MM/yyyy", "MM/dd/yyyy"]}
              value={p.dateFormat}
            />
            <Select
              name="timeFormat"
              label="Clock (hours)"
              options={["24", "12"]}
              value={p.timeFormat}
            />
          </div>
          <h3 className="font-semibold">Chat and privacy</h3>
          <div className={grid}>
            {Object.entries(privacy).map(([k, v]) => (
              <label key={k}>
                <input type="checkbox" name={k} defaultChecked={p[k] !== false} /> {v}
              </label>
            ))}
          </div>
        </div>
      </Save>
    </Card>
  );
}
function Security({ email, sessions }) {
  const password = (
    <label>
      Current password
      <Input
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        maxLength={128}
      />
    </label>
  );
  return (
    <>
      <Card className={panel}>
        <h2 className="text-lg font-semibold">Account security</h2>
        <p className="break-all">Verified email · {email}</p>
        <p>
          Changing your password or confirming a new email signs out all devices. Open timers
          continue. Check out in{" "}
          <Link className="underline" href="?view=time">
            Time Tracking
          </Link>{" "}
          first if needed.
        </p>
        <Save label="Send verification code" build={(f) => ({ action: "email", ...f })}>
          <div className={grid}>
            <label>
              New email
              <Input name="email" type="email" required />
            </label>
            {password}
          </div>
        </Save>
        <Save label="Confirm email and sign out" build={(f) => ({ action: "confirm", ...f })}>
          <label>
            Eight-digit code · valid for ten minutes in this session
            <Input name="code" required pattern="[0-9]{8}" autoComplete="one-time-code" />
          </label>
        </Save>
        <hr />
        <Save label="Change password and sign out" build={(f) => ({ action: "password", ...f })}>
          <div className={grid}>
            {password}
            <label>
              New password · 15–128 characters
              <Input
                type="password"
                autoComplete="new-password"
                name="password"
                minLength={15}
                maxLength={128}
                required
              />
            </label>
          </div>
        </Save>
      </Card>
      <Card className={panel}>
        <h2 className="text-lg font-semibold">Active sessions</h2>
        {sessions.map((s) => (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
            key={s.id}
          >
            <p>
              {s.current ? "This session" : "Other session"} ·{" "}
              {s.remember ? "Remembered" : "Standard"}
              <br />
              Last active <Timestamp value={s.lastSeenAt} /> · Expires{" "}
              <Timestamp value={s.expiresAt} />
            </p>
            {!s.current && (
              <Save label="Revoke" build={() => ({ action: "revoke", sessionId: s.id })} />
            )}
          </div>
        ))}
        <AccountActions />
      </Card>
    </>
  );
}
const categories = [
  "message",
  "mention",
  "contact",
  "task",
  "deadline",
  "project",
  "member",
  "time",
];
function Workspace({ workspace, workspaceId }) {
  const p = workspace.policy;
  return (
    <Card className={panel}>
      <h2 className="text-lg font-semibold">Workspace settings</h2>
      <Link href="?view=admin" className="underline">
        Manage roles, permissions, member activation and audit history
      </Link>
      <Save
        label="Save workspace settings"
        build={(f) => ({
          action: "workspace",
          workspaceId,
          version: workspace.version,
          name: f.name,
          logo: f.logo,
          policy: {
            priority: f.priority,
            visibility: f.visibility,
            inviteDays: Number(f.inviteDays),
            recentDays: Number(f.recentDays),
            reminderHours: Number(f.reminderHours),
            disabled: categories.filter((k) => f[k]),
          },
        })}
      >
        <div key={workspace.version} className="grid gap-4">
          <label>
            Workspace name
            <Input defaultValue={workspace.name} name="name" maxLength={80} required />
          </label>
          <Picture label="Workspace logo" name="logo" value={workspace.logo} />
          <div className={grid}>
            <Select
              label="Default project priority"
              name="priority"
              options={["low", "normal", "high", "urgent"]}
              value={p.priority}
            />
            <Select
              label="Default project visibility"
              name="visibility"
              options={["private", "workspace"]}
              value={p.visibility}
            />
            {[
              ["inviteDays", "New invitation validity (days)", 30],
              ["reminderHours", "Remind about open work sessions after (hours)", 48],
              ["recentDays", "Recent history retention (days)", 3650],
            ].map(([k, label, max]) => (
              <label key={k}>
                {label}
                <Input type="number" name={k} required min={1} max={max} defaultValue={p[k]} />
              </label>
            ))}
          </div>
          <p>
            Expired recents disappear from lists and are pruned on the next library update. Project
            records and audit logs are preserved.
          </p>
          <h3 className="font-semibold">Suppress workspace notifications</h3>
          <div className={grid}>
            {categories.map((k) => (
              <label key={k}>
                <input type="checkbox" name={k} defaultChecked={p.disabled.includes(k)} /> {k}
              </label>
            ))}
          </div>
        </div>
      </Save>
    </Card>
  );
}
export default function Settings({ workspaceId }) {
  const { profile, email, sessions, workspace, error, reload } = useSettings();
  return (
    <section className="mx-auto grid max-w-4xl gap-5">
      <h1 className="text-2xl font-semibold">Settings</h1>
      {error && (
        <p role="alert">
          {error} <Button onClick={reload}>Retry</Button>
        </p>
      )}
      {profile ? (
        <>
          <Personal profile={profile} />
          <Card className={panel}>
            <NotificationPreferences />
          </Card>
          <Security email={email} sessions={sessions} />
          {workspace && <Workspace workspace={workspace} workspaceId={workspaceId} />}
        </>
      ) : (
        !error && <p role="status">Loading preferences…</p>
      )}
    </section>
  );
}
