import { cn } from "@/lib/utils";
export function Card({ className, ...props }) {
  return <div className={cn("rounded-lg border bg-card shadow-xs", className)} {...props} />;
}
export function CardHeader({ className, ...props }) {
  return <div className={cn("p-6 pb-3", className)} {...props} />;
}
export function CardContent({ className, ...props }) {
  return <div className={cn("p-6 pt-3", className)} {...props} />;
}
