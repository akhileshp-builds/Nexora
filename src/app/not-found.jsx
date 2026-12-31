import Link from "next/link";
import StatusPanel from "@/components/feedback/StatusPanel";
export default function NotFound() {
  return (
    <StatusPanel title="Page not found">
      <Link href="/" className="text-primary underline underline-offset-4">
        Return home
      </Link>
    </StatusPanel>
  );
}
