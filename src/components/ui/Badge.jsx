import { cn } from "@/lib/utils";
export function Badge({ className, variant = "neutral", ...props }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
        variant === "success" ? "bg-accent text-accent-foreground" : "bg-muted text-foreground",
        className,
      )}
      {...props}
    />
  );
}
