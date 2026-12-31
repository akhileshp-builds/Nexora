import Link from "next/link";
import { ArrowRight, FolderKanban, Users, Clock3 } from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import DemoModal from "@/components/public/DemoModal";
import { Card } from "@/components/ui/Card";
const features = [
  {
    icon: FolderKanban,
    title: "Plan with clarity",
    description: "Organize projects, tasks and milestones in one workspace.",
  },
  {
    icon: Users,
    title: "Work together",
    description: "Keep conversations, updates and resources connected to your work.",
  },
  {
    icon: Clock3,
    title: "Understand progress",
    description: "Track time and see how your team's work is moving forward.",
  },
];
export default function Home() {
  return (
    <PublicShell>
      <section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
        <div>
          <h1 className="max-w-xl text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            Bring your team’s work together.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
            Nexora is your shared workspace for project management, team collaboration and time
            tracking. Move from planning to delivery with clarity.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Get started <ArrowRight size={17} />
            </Link>
            <DemoModal />
          </div>
          <p className="mt-5 text-sm text-muted-foreground">Workspace access is invitation-only.</p>
        </div>
        <div className="grid gap-3">
          {features.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="flex items-start gap-4 p-5 sm:p-6">
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                <Icon size={22} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
