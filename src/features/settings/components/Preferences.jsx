"use client";
import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { DateTime } from "luxon";
import { signOut } from "next-auth/react";
const Context = createContext({});
export const useSettings = () => useContext(Context);
export const useZone = () => useSettings().profile?.preferences.timezone;
export function Timestamp({ value, dateOnly = false }) {
  const p = useSettings().profile?.preferences;
  if (!p?.timezone)
    return (
      <time suppressHydrationWarning>
        {dateOnly ? new Date(value).toLocaleDateString() : new Date(value).toLocaleString()}
      </time>
    );
  const date = DateTime.fromJSDate(new Date(value), { zone: p.timezone });
  return (
    <time title={p.timezone}>
      {date.toFormat(
        p.dateFormat + (dateOnly ? "" : p.timeFormat === "12" ? " hh:mm a" : " HH:mm"),
      )}
    </time>
  );
}
export async function request(body, url = "/api/v1/settings") {
  const response = await fetch(url, {
    cache: "no-store",
    ...(body && {
      method: "POST",
      headers: { "content-type": "application/json", "x-nexora": "1" },
      body: JSON.stringify(body),
    }),
  });
  if (response.status === 401) location.replace("/login");
  const result = await response.json();
  if (!response.ok) throw Error(result.error.message);
  return result.data;
}
export async function finish() {
  window.dispatchEvent(new Event("nexora-logout"));
  try {
    localStorage.setItem("nexora:logout", crypto.randomUUID());
  } catch {
    /* Storage unavailable */
  }
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    /* Browser push may be disabled */
  }
  try {
    await signOut({ redirect: false });
  } finally {
    location.replace("/login");
  }
}
export default function Preferences({ children, workspaceId, userId }) {
  const [data, set] = useState({}),
    [error, report] = useState("");
  const { setTheme } = useTheme();
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const next = await request(null, "/api/v1/settings?workspaceId=" + workspaceId);
      if (sequence.current !== id) return;
      if (next.userId !== userId) {
        location.reload();
        return;
      }
      set(next);
      report("");
    } catch (e) {
      if (sequence.current === id) {
        report(e.message);
        set({});
      }
    }
  }, [userId, workspaceId]);
  useEffect(() => {
    const init = setTimeout(reload, 0),
      poll = setInterval(() => {
        if (!document.hidden) void reload();
      }, 30000);
    function restore(event) {
      if (event.persisted) void reload();
    }
    window.addEventListener("focus", reload);
    window.addEventListener("pageshow", restore);
    function logout(event) {
      if (event.key === "nexora:logout") {
        window.dispatchEvent(new Event("nexora-logout"));
        location.replace("/login");
      }
    }
    window.addEventListener("storage", logout);
    return () => {
      clearTimeout(init);
      clearInterval(poll);
      window.removeEventListener("storage", logout);
      window.removeEventListener("focus", reload);
      window.removeEventListener("pageshow", restore);
    };
  }, [reload]);
  const theme = data.profile?.preferences.theme;
  useEffect(() => {
    if (theme) setTheme(theme);
  }, [theme, setTheme]);
  async function appearance(preferences) {
    try {
      await request({ action: "appearance", preferences });
      await reload();
    } catch (e) {
      report(e.message);
    }
  }
  return (
    <Context.Provider value={{ ...data, reload, error, appearance }}>{children}</Context.Provider>
  );
}
