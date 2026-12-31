"use client";
import { signOut } from "next-auth/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { submitAction } from "./submitAction";
export default function AccountActions({ owner }) {
  const [message, setMessage] = useState("");
  async function run(action, data) {
    try {
      await submitAction(action, data);
      if (action === "logout-all") await signOut({ callbackUrl: "/login" });
      else setMessage("Request processed.");
    } catch {
      setMessage("Request failed. Check your access and try again.");
    }
  }
  return (
    <>
      {owner && (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(event.nativeEvent.submitter.value, { email: event.currentTarget.email.value });
          }}
        >
          <label>
            Member email
            <Input type="email" name="email" required />
          </label>
          <div className="flex flex-wrap gap-2">
            {["invite", "activate", "deactivate"].map((action) => (
              <Button key={action} type="submit" value={action} className="capitalize">
                {action}
              </Button>
            ))}
          </div>
        </form>
      )}
      <p role="status">{message}</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => signOut({ callbackUrl: "/login" })}>Sign out</Button>
        <Button variant="outline" onClick={() => run("logout-all", {})}>
          Sign out from all devices
        </Button>
      </div>
    </>
  );
}
