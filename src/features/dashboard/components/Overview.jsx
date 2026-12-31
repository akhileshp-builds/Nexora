import { Folder, SquareCheck, Users, Clock, ChartColumn, ChartPie, FolderOpen } from "lucide-react";
import { Card } from "@/components/ui/Card";
import Link from "next/link";
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
} from "@/components/ui/Table";
import { HoursToday } from "@/features/time/components/TimeTracking";
import CreateProject from "./CreateProject";
import { canCreateProject } from "../navigation";
export default function Overview({ data, name, projectsOnly = false }) {
  const { projects, space, actor } = data;
  const sum = (k) => projects.reduce((n, p) => n + (p.counts[k] || 0), 0);
  const total = sum("total"),
    done = sum("Done"),
    running = sum("In Progress"),
    review = sum("Review");
  const values = [done, running, review, total - done - running - review];
  const percent = (n) => (100 * n) / (total || 1) + "%";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
            {projectsOnly ? "Projects" : "Welcome back, " + name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {projectsOnly ? "Projects you lead" : "Here’s an overview of your workspace."}
          </p>
        </div>
        {canCreateProject(actor) && <CreateProject workspaceId={space._id} />}
      </div>
      {!projectsOnly && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            [Folder, "Active Projects", projects.length],
            [SquareCheck, "Open Tasks", total - done],
            [Users, "Team Online"],
            [Clock, "Hours Today", <HoursToday key="hours" workspaceId={space._id} />],
          ].map(([Icon, label, count]) => (
            <Card key={label} className="p-4">
              <Icon className="mb-4 text-primary" size={23} />
              <div className="text-2xl font-semibold tabular-nums">
                {count ?? (
                  <span aria-label="Unavailable" title="Data unavailable">
                    —
                  </span>
                )}
              </div>
              <p className="text-sm">{label}</p>
            </Card>
          ))}
        </div>
      )}
      <div
        className={
          projectsOnly ? "" : "grid gap-4 2xl:grid-cols-[1.4fr_1fr] xl:grid-cols-[1.25fr_1fr]"
        }
      >
        <Card className="min-w-0">
          <h2 className="flex items-center gap-2 p-5 font-semibold">
            <ChartColumn size={19} />
            Project Progress
          </h2>
          <Table aria-label="Project progress">
            <TableHead>
              <TableRow>
                {["Project", "Progress", "Tasks", "Due date"].map((label) => (
                  <TableHeaderCell key={label}>{label}</TableHeaderCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {projects.length ? (
                projects.map((item) => (
                  <TableRow key={item._id}>
                    <TableCell className="max-w-52 break-words p-4 font-medium">
                      <Link
                        className="text-primary hover:underline"
                        href={"/workspace/" + space._id + "?view=projects&q=" + item._id}
                      >
                        {item.name}
                      </Link>
                    </TableCell>
                    <TableCell>{item.progress == null ? "—" : item.progress + "%"}</TableCell>
                    <TableCell>{item.counts.total}</TableCell>
                    <TableCell>{item.dueAt?.slice(0, 10) ?? "—"}</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="p-10 text-center text-sm">
                    <FolderOpen
                      aria-hidden="true"
                      className="mx-auto mb-3 text-primary"
                      size={28}
                    />
                    No active projects yet
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
        {!projectsOnly && (
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <ChartPie size={19} />
              Task Overview
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-5 py-6">
              <div
                role="img"
                aria-label={total + " tasks"}
                style={
                  total
                    ? {
                        background:
                          "radial-gradient(circle,var(--surface) 54%,transparent 55%),conic-gradient(var(--action) " +
                          percent(done) +
                          ",var(--muted-foreground) 0 " +
                          percent(done + running) +
                          ",var(--foreground) 0 " +
                          percent(done + running + review) +
                          ",var(--elevated) 0)",
                      }
                    : undefined
                }
                className="grid size-32 place-content-center rounded-full bg-muted text-center"
              >
                <strong className="text-xl">{total}</strong>
                <span className="text-xs">Tasks</span>
              </div>
              <ul className="grid gap-2 text-sm">
                {["Completed", "In progress", "Review", "Pending"].map((label, i) => (
                  <li key={label} className="flex justify-between gap-5">
                    <span>{label}</span>
                    <span>{values[i]}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        )}
      </div>
      <p className="text-xs text-muted-foreground">A dash means data is unavailable.</p>
    </div>
  );
}
