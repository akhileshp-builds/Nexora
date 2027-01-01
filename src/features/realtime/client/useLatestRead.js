"use client";
import { useCallback, useRef, useEffect } from "react";
// Revalidation may arrive from focus, polling and the event bus at once.
// Cancel only replaceable reads, never writes or receipts.
export function useLatestRead() {
  const pending = useRef(null);
  const cancel = useCallback(() => pending.current?.abort(), []);
  useEffect(() => cancel, [cancel]);
  return useCallback(() => {
    cancel();
    const controller = new AbortController();
    pending.current = controller;
    return controller.signal;
  }, [cancel]);
}
