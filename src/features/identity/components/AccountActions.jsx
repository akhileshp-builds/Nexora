"use client";
import { signOut } from "next-auth/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { submitAction } from "./submitAction";
export default function AccountActions() {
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
