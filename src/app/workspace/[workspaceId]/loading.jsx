import { Skeleton } from "@/components/ui/Skeleton";
export default function Loading() {
  return (
    <div role="status" className="space-y-6 p-6">
      <span className="sr-only">Loading workspace</span>
      <Skeleton className="h-14" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <Skeleton className="h-32" key={key} />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
