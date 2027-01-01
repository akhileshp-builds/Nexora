"use client";
import dynamic from "next/dynamic";
const loading = () => (
  <p className="p-4 text-sm text-muted-foreground" role="status">
    Loading view…
  </p>
);
export const Calendar = dynamic(() => import("@/features/planning/components/Calendar"), {
  loading,
});
export const Reports = dynamic(() => import("@/features/reports/components/Reports"), { loading });
export const Resources = dynamic(() => import("@/features/resources/components/Resources"), {
  loading,
});
export const Messages = dynamic(() => import("@/features/chat/components/Messages"), { loading });
export const TimeTracking = dynamic(() => import("@/features/time/components/TimeTracking"), {
  loading,
});
export const Console = dynamic(() => import("@/features/workspaces/components/Console"), {
  loading,
});
export const ProjectConsole = dynamic(
  () => import("@/features/projects/components/ProjectConsole"),
  { loading },
);
export const Settings = dynamic(() => import("@/features/settings/components/Settings"), {
  loading,
});
