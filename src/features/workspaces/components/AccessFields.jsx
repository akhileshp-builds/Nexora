"use client";
import { useState } from "react";
import { roles, permissions, canAssign } from "../permissions";
export default function AccessFields({ actor, member }) {
  const [role, setRole] = useState(member?.role ?? "member");
  const allowed = roles[role].filter((key) => actor.permissions.includes(key));
  return (
    <>
      <label className="grid gap-2">
        Role
        <select
          className="rounded-lg border bg-card p-3 capitalize"
          name="role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          {Object.keys(roles)
            .filter(
              (key) =>
                canAssign(actor, key, key === "owner" ? roles.owner : []) &&
                (member || key !== "owner"),
            )
            .map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
        </select>
      </label>
      <fieldset key={role} className="grid gap-2">
        <legend className="mb-2 font-medium">Allowed permissions</legend>
        {allowed.map((key) => (
          <label className="flex gap-2" key={key}>
            <input
              type="checkbox"
              disabled={role === "owner"}
              name="permissions"
              value={key}
              defaultChecked={role === member?.role ? member.permissions.includes(key) : true}
            />
            {permissions[key]}
          </label>
        ))}
        {!allowed.length && <p>Personal workspace access only</p>}
      </fieldset>
    </>
  );
}
