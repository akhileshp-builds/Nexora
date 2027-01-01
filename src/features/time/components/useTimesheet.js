"use client";
import { useZone } from "@/features/settings/components/Preferences";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRecovery } from "@/features/realtime/client/RealtimeProvider";
import { bounds, localDate } from "../duration";
export function useTimesheet(workspaceId, day = "", mode = "Daily", employee = "") {
  const zone = useZone();
  const url = "/api/v1/workspaces/" + workspaceId + "/time";
  const [snapshot, setSnapshot] = useState(null),
    [now, tick] = useState(0);
  const [error, report] = useState(""),
    [busy, setBusy] = useState(false);
  const seq = useRef(0),
    locked = useRef(false),
    retry = useRef(null);
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const range = bounds(day || localDate(new Date(), zone), mode, zone);
      const params = new URLSearchParams({ ...range, ...(employee ? { userId: employee } : {}) });
      const response = await fetch(url + "?" + params, { cache: "no-store" });
      const result = await response.json();
      if (n !== seq.current) return;
      if (!response.ok) {
        setSnapshot(null);
        report(result.error.message);
        return;
      }
      const { data } = result;
      if (data.current && retry.current && JSON.parse(retry.current.payload).action === "check-in")
        retry.current = null;
      report((previous) => (previous.startsWith("Connection interrupted") ? "" : previous));
      tick(data.now);
      setSnapshot({ ...data, range, employee, received: performance.now() });
    } catch {
      if (n === seq.current) report("Connection interrupted. Reconnecting…");
    }
  }, [day, mode, employee, url, zone]);
  useRecovery(load);

  useEffect(() => {
    const refresh = () => {
      report("");
      void load();
    };
    const initial = setTimeout(refresh, 0);
    const poll = setInterval(() => void load(), 30000);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    function sync(event) {
      if (event.key === "nexora:time") refresh();
    }
    window.addEventListener("storage", sync);
    return () => {
      // Each new load supersedes any older response.
      clearTimeout(initial);
      clearInterval(poll);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", sync);
    };
  }, [load]);
  useEffect(() => {
    if (
      snapshot?.current?.state !== "Working" &&
      !snapshot?.rows.some((row) => row.state === "Working")
    )
      return;
    const timer = setInterval(
      () => tick(snapshot.now + performance.now() - snapshot.received),
      1000,
    );
    return () => clearInterval(timer);
  }, [snapshot]);
  async function send(command, row) {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    report("");
    const payload = JSON.stringify({
      ...command,
      ...(row ? { sessionId: row._id, version: row.version } : {}),
    });
    try {
      if (retry.current?.payload !== payload)
        retry.current = { payload, requestId: crypto.randomUUID() };
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-nexora": "1" },
        body: JSON.stringify({ ...JSON.parse(payload), requestId: retry.current.requestId }),
      });
      const result = await res.json();
      if (!res.ok) {
        if (res.status < 500) retry.current = null;
        report(result.error.message);
        await load();
        return false;
      }
      retry.current = null;
      try {
        localStorage.setItem("nexora:time", crypto.randomUUID());
      } catch {
        /* Polling still works when storage is disabled. */
      }
      await load();
      return true;
    } catch {
      report("Could not confirm this change. Retry to check the saved result.");
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { snapshot, now, error, busy, send, report };
}
