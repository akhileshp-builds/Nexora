"use client";
import { useSettings } from "@/features/settings/components/Preferences";
import { createContext, useContext, useEffect, useEffectEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { openStream } from "./stream";
import { channelName } from "../contracts";
const Live = createContext(null);
export function useConnectionState() {
  return useContext(Live)?.state || "disabled";
}
export function useSubscription(type, listener, channel) {
  const bus = useContext(Live)?.bus;
  const receive = useEffectEvent(listener);
  useEffect(() => {
    if (!bus) return;
    const handler = ({ detail }) => {
      if (!channel || channel === detail?.channel) receive(detail?.event);
    };
    bus.addEventListener(type, handler);
    return () => bus.removeEventListener(type, handler);
  }, [bus, type, channel]);
}
export function usePresenceBus() {
  return useContext(Live)?.bus;
}
export function useRecovery(listener) {
  useSubscription("recover", listener);
}
export default function RealtimeProvider({ workspaceId, enabled, children }) {
  const visible = useSettings().profile?.preferences.presence !== false;
  const router = useRouter();
  const [bus] = useState(() => new EventTarget());
  const [state, status] = useState("disabled");
  useEffect(() => {
    if (!enabled) return;
    let closed = false,
      stop,
      refresh;
    function recover() {
      if (closed || refresh) return;
      refresh = setTimeout(function reload() {
        if (
          document.querySelector('[role="dialog"]') ||
          document.activeElement?.matches("input,textarea,[contenteditable=true]")
        ) {
          refresh = setTimeout(reload, 1000);
          return;
        }
        refresh = null;
        bus.dispatchEvent(new Event("recover"));
        router.refresh();
      }, 250);
    }
    async function token() {
      const response = await fetch("/api/v1/workspaces/" + workspaceId + "/realtime/token", {
        method: "POST",
        headers: { "x-nexora": "1" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Authorization unavailable");
      return (await response.json()).data;
    }
    async function init() {
      const { Realtime } = await import("ably");
      if (closed) return;
      stop = openStream({
        create: (options) => new Realtime(options),
        token,
        bus,
        status,
        recover,
        emit(event) {
          bus.dispatchEvent(
            new CustomEvent(event.type, { detail: { event, channel: channelName(event.scope) } }),
          );
          if (!/^(message|contact)\./.test(event.type)) recover();
        },
      });
    }
    init().catch(() => {
      if (!closed) {
        status("failed");
        recover();
      }
    });
    function disconnect() {
      closed = true;
      stop?.();
      clearTimeout(refresh);
    }
    window.addEventListener("nexora-logout", disconnect);
    window.addEventListener("online", recover);
    window.addEventListener("pageshow", recover);
    return () => {
      window.removeEventListener("nexora-logout", disconnect);
      disconnect();
      window.removeEventListener("online", recover);
      window.removeEventListener("pageshow", recover);
    };
  }, [bus, workspaceId, enabled, router, visible]);
  return <Live.Provider value={{ bus, state }}>{children}</Live.Provider>;
}
