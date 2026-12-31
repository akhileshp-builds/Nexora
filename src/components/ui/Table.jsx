import { cn } from "@/lib/utils";
export function Table({ className, ...props }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  );
}
export function TableHead(props) {
  return <thead className="border-b bg-muted text-xs" {...props} />;
}
export function TableBody(props) {
  return <tbody className="divide-y" {...props} />;
}
export function TableRow(props) {
  return <tr {...props} />;
}
export function TableHeaderCell(props) {
  return <th scope="col" className="px-4 py-3 font-medium" {...props} />;
}
export function TableCell(props) {
  return <td className="px-4 py-3" {...props} />;
}
