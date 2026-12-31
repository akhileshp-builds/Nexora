import { Inbox } from "lucide-react";
export function EmptyState({ title, description, action }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-lg border border-dashed p-8 text-center">
      <Inbox aria-hidden="true" className="text-muted-foreground" />
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}
