import { CircleCheck } from "lucide-react";
import StatusPanel from "@/components/feedback/StatusPanel";
export default function Home() {
  return (
    <StatusPanel title="Application is running">
      <p className="flex items-center gap-2 text-sm font-medium text-primary">
        <CircleCheck aria-hidden="true" size={18} />
        Phase 01 · Project foundation
      </p>
    </StatusPanel>
  );
}
