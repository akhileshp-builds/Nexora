import { it, expect } from "vitest";
import { schemas } from "@/features/identity/schemas/auth.schema";
import { commands } from "@/features/workspaces/schemas/workspace.schema";
import { command } from "@/features/settings/schemas/settings.schema";
it("allows signup names to round-trip through profile preferences", () => {
  const { displayName } = schemas.signup.parse({
    displayName: "A".repeat(120),
    email: "profile@example.test",
    token: "a".repeat(43),
    password: "synthetic-test-password",
  });
  const profile = {
    action: "profile",
    displayName,
    version: 0,
    designation: "",
    department: "",
    image: "",
    preferences: {
      timezone: "UTC",
      timeFormat: "24",
      dateFormat: "yyyy-MM-dd",
      theme: "system",
      navigation: "expanded",
      inbox: "open",
      presence: true,
      lastSeen: true,
      receipts: true,
      typing: true,
    },
  };
  expect(command.safeParse({ ...profile, displayName: displayName + "A" }).success).toBe(false);
  expect(command.parse(profile).displayName).toBe(displayName);
});
it("allows a valid single-character workspace to save a policy", () => {
  const { name } = commands.parse({ action: "create", name: "Q" });
  const policy = {
    action: "workspace",
    version: 0,
    workspaceId: "a".repeat(24),
    name,
    logo: "",
    policy: {
      priority: "normal",
      visibility: "private",
      inviteDays: 7,
      reminderHours: 12,
      recentDays: 365,
      disabled: [],
    },
  };
  expect(command.safeParse({ ...policy, name: " " }).success).toBe(false);
  expect(command.parse(policy).name).toBe(name);
});

it("requires scalar identity and workspace fields at the validation boundary", () => {
  const objectValue = { value: "ordinary text" };
  expect(schemas.forgot.safeParse({ email: objectValue }).success).toBe(false);
  expect(commands.safeParse({ action: "rename", name: objectValue, revision: 1 }).success).toBe(
    false,
  );
  expect(command.safeParse({ action: "revoke", sessionId: objectValue }).success).toBe(false);
});
