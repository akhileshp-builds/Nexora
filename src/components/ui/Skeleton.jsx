import { cn } from "@/lib/utils";
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-lg bg-muted motion-safe:animate-pulse", className)}
      {...props}
    />
  );
}
