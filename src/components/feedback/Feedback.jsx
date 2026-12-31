import { AlertCircle, Info } from "lucide-react";
export function Feedback({ children, error = false }) {
  const Icon = error ? AlertCircle : Info;
  return (
    <div
      role={error ? "alert" : "status"}
      className="flex gap-3 rounded-lg border bg-muted p-4 text-sm"
    >
      <Icon
        aria-hidden="true"
        className={error ? "shrink-0 text-destructive" : "shrink-0 text-primary"}
        size={20}
      />
      <div>{children}</div>
    </div>
  );
}
