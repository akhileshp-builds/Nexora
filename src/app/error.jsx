"use client";
import StatusPanel from "@/components/feedback/StatusPanel";
import { Button } from "@/components/ui/Button";
export default function ErrorBoundary({ reset }) {
  return (
    <StatusPanel title="This page couldn’t load">
      <Button onClick={reset}>Try again</Button>
    </StatusPanel>
  );
}
