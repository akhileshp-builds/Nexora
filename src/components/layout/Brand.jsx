import Link from "next/link";
import { Layers } from "lucide-react";
export default function Brand() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight">
      <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Layers size={22} aria-hidden="true" />
      </span>
      Nexora
    </Link>
  );
}
