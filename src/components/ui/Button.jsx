import { cn } from "@/lib/utils";
export function Button({ className, type = "button", ...props }) {
  return (
    <button
      type={type}
      className={cn(
        "cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
        className,
      )}
      {...props}
    />
  );
}
