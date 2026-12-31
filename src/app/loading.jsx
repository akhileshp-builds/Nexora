import StatusPanel from "@/components/feedback/StatusPanel";
export default function Loading() {
  return (
    <StatusPanel title="Loading…">
      <div
        role="status"
        aria-label="Loading"
        className="h-2 rounded-full bg-muted motion-safe:animate-pulse"
      />
    </StatusPanel>
  );
}
