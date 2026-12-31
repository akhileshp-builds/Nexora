import { cn } from "@/lib/utils";
export function Button({ className, type = "button", variant = "primary", ...props }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 enabled:cursor-pointer",
        variant === "outline"
          ? "border bg-card hover:bg-muted"
          : "bg-primary text-primary-foreground enabled:hover:opacity-90",
        className,
      )}
      {...props}
    />
  );
}
