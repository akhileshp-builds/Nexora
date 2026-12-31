"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function useWorkspace() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(workspaceId, command) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/workspaces/" + workspaceId, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Nexora": "1" },
        body: JSON.stringify(command),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error.message);
        if (result.error.code === "DELIVERY_FAILED") return "saved";
        return false;
      }
      if (command.action === "create" || command.action === "accept")
        router.push("/workspace/" + (result.data.id ?? workspaceId));
      router.refresh();
      return true;
    } catch {
      setError("Unable to reach Nexora. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, error, busy };
}
