"use client";
import { total } from "../duration";
import { useTimesheet } from "./useTimesheet";
export function HoursToday({ workspaceId }) {
  const { snapshot, now, error } = useTimesheet(workspaceId);
  if (!snapshot) return <span aria-label={error || "Loading hours"}>—</span>;
  return (total(snapshot, now) / 3600000).toFixed(2) + " h";
}
