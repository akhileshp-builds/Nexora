"use client";
import { useRowPage } from "@/components/ui/RowPager";
import { useZone } from "@/features/settings/components/Preferences";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { DateTime } from "luxon";
import { Download, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { priorities, statuses } from "../../tasks/workflow";
import { categories, display, labels, note, download } from "../display";
const Charts = dynamic(() => import("./Charts"), {
  ssr: false,
  loading: () => (
    <div role="status" className="h-64 motion-safe:animate-pulse rounded-lg bg-muted">
      <span className="sr-only">Loading charts…</span>
    </div>
  ),
});
const input = "min-h-10 w-full min-w-0 rounded-lg border bg-card px-2 text-sm text-foreground";
function range(mode, date, zone) {
  const unit = { Daily: "day", Weekly: "week", Monthly: "month" }[mode];
  const base = DateTime.fromISO(date, { zone });
  return { from: base.startOf(unit).toISODate(), to: base.endOf(unit).toISODate() };
}
function Table({ title, rows, fields }) {
  const { visible, pager } = useRowPage(rows);
  return (
    <Card className="min-w-0 overflow-hidden">
      <h2 className="px-5 py-4 font-semibold">{title}</h2>
      <div className="max-h-96 overflow-auto">
        <table aria-label={title} className="w-full text-right text-sm whitespace-nowrap">
          <thead className="sticky top-0 z-10 bg-muted text-xs">
            <tr>
              <th className="p-3 text-left">Name</th>
              {fields.map((k) => (
                <th key={k} className="p-3">
                  {labels[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr key={i} className="border-t hover:bg-accent">
                <th
                  scope="row"
                  className="max-w-56 p-3 text-left font-medium whitespace-normal break-words"
                >
                  {row.name}
                </th>
                {fields.map((k) => (
                  <td key={k} className="p-3 tabular-nums">
                    {k === "progress" && row[k] != null && (
                      <progress
                        className="mr-2 h-1.5 w-16 accent-primary"
                        aria-label={row.name + " progress"}
                        value={row[k]}
                        max={100}
                      />
                    )}
                    {display(k, row[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pager}
    </Card>
  );
}
export default function Reports({ workspaceId, userId, admin }) {
  const preferredZone = useZone();
  const [revision, bump] = useState(0);
  const [category, choose] = useState(0),
    [period, setPeriod] = useState("Monthly"),
    [filters, setFilters] = useState(null),
    [snapshot, setSnapshot] = useState(null),
    [error, report] = useState(""),
    [exporting, setExporting] = useState(false);
  const employee = category === 2 || category === 5;
  const selfOnly = !admin && (employee || category === 4);
  const config = categories[category];
  useEffect(() => {
    const init = setTimeout(() => {
      const zone = preferredZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      setFilters({ zone, ...range("Monthly", DateTime.now().setZone(zone).toISODate(), zone) });
    }, 0);
    return () => clearTimeout(init);
  }, [preferredZone]);
  const query = filters
    ? new URLSearchParams(
        Object.entries({ ...filters, ...(selfOnly && { member: userId }) }).filter(([, v]) => v),
      ).toString()
    : "";
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/v1/workspaces/" + workspaceId + "/reports?" + query, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await res.json();
        if (controller.signal.aborted) return;
        setSnapshot({ query, ...(res.ok ? { data: body.data } : { error: body.error.message }) });
      } catch {
        if (!controller.signal.aborted) setSnapshot({ query, error: "Unable to load reports." });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, workspaceId, revision]);
  const ready = snapshot?.query === query;
  const data = ready ? snapshot.data : null;
  const available = snapshot?.data;
  const rows = data && (employee ? data.people : data.projects);
  const change = (patch) => {
    report("");
    setFilters((prev) => ({ ...prev, ...patch }));
  };
  const refresh = () => {
    setSnapshot(null);
    bump((n) => n + 1);
  };
  const pick = (key, label, options, first) => (
    <label className="grid min-w-0 gap-1">
      {label}
      <select
        className={input}
        value={key === "member" && selfOnly ? userId : filters[key] || ""}
        disabled={key === "member" && selfOnly}
        onChange={(e) => change({ [key]: e.target.value })}
      >
        <option value="">{first}</option>
        {options?.map((o) => (
          <option key={o.id || o} value={o.id || o}>
            {typeof o === "string" ? o : o.name || "Member"}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="grid min-w-0 gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
          <p className="text-sm text-muted-foreground">
            Your project memberships ·{" "}
            {admin ? "Authorized team data" : "Personal time and employee data"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["csv", "xlsx"].map((format) => (
            <Button
              key={format}
              disabled={!data || exporting}
              variant="outline"
              onClick={async () => {
                setExporting(true);
                try {
                  await download(data, format);
                } catch {
                  report("Export failed. Try again.");
                } finally {
                  setExporting(false);
                }
              }}
            >
              <Download size={15} />
              Export {format.toUpperCase()}
            </Button>
          ))}
        </div>
      </header>
      <Card className="grid min-w-0 gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className={input + " flex-1 font-medium sm:max-w-xs"}
            aria-label="Report category"
            value={category}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {categories.map((c, i) => (
              <option key={c.title} value={i}>
                {c.title}
              </option>
            ))}
          </select>
          {filters && (
            <div className="flex flex-wrap rounded-lg bg-muted p-1 text-xs">
              {["Daily", "Weekly", "Monthly", "Custom"].map((mode) => (
                <button
                  className="rounded-md px-2 py-2 aria-pressed:bg-card aria-pressed:text-primary"
                  key={mode}
                  aria-pressed={mode === period}
                  onClick={() => {
                    setPeriod(mode);
                    if (mode !== "Custom")
                      change(
                        range(mode, DateTime.now().setZone(filters.zone).toISODate(), filters.zone),
                      );
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}
          <Button aria-label="Refresh reports" variant="outline" onClick={refresh}>
            <RefreshCw size={15} />
          </Button>
        </div>
        {filters && (
          <div className="grid min-w-0 grid-cols-1 gap-3 text-xs text-muted-foreground sm:grid-cols-2 xl:grid-cols-4">
            {["from", "to"].map((key) => (
              <label key={key} className="grid min-w-0 gap-1">
                {key === "from" ? "From" : "Through"}
                <input
                  className={input}
                  type="date"
                  value={filters[key]}
                  onChange={(e) => {
                    setPeriod("Custom");
                    change({ [key]: e.target.value });
                  }}
                />
              </label>
            ))}
            <label className="grid min-w-0 gap-1">
              Time zone
              <input
                className={input}
                list="zones"
                value={filters.zone}
                onChange={(e) => change({ zone: e.target.value })}
              />
              <datalist id="zones">
                {[...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
            </label>
            {pick("project", "Project", available?.projectOptions, "All permitted projects")}
            {pick("member", "Member", available?.memberOptions, "All assignees")}
            {pick("priority", "Priority", priorities, "All priorities")}
            {pick("status", "Task status", statuses, "All statuses")}
            <Button
              variant="outline"
              className="self-end"
              onClick={() => {
                setPeriod("Monthly");
                const zone = preferredZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
                setFilters({
                  zone,
                  ...range("Monthly", DateTime.now().setZone(zone).toISODate(), zone),
                });
              }}
            >
              Reset filters
            </Button>
          </div>
        )}
      </Card>
      {error && <p role="alert">{error}</p>}
      {!ready ? (
        <p role="status">Loading reports…</p>
      ) : snapshot.error ? (
        <p role="alert">{snapshot.error} Check the time zone and use a range of 1–366 days.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{config.title}</h2>
            <p className="text-xs text-muted-foreground">
              As of {new Date(data.asOf).toLocaleString(undefined, { timeZone: data.filters.zone })}{" "}
              · {data.filters.zone}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {config.cards.map((k) => (
              <Card className="min-w-0 p-4" key={k}>
                <p className="text-xs font-medium text-muted-foreground">{labels[k]}</p>
                <strong className="my-2 block text-2xl tracking-tight tabular-nums">
                  {display(k, data.summary[k])}
                </strong>
                <p className="text-xs text-muted-foreground">{note(k, data.summary)}</p>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            The date range applies to completions, decisions and hours. Workload, deadlines and
            progress reflect current records.{" "}
            {data.summary.open > 0 && "Open sessions make hours provisional."} Exports include all
            filtered tables.
          </p>
          {!data.summary.projects ? (
            <Card className="p-6">No active project memberships to report.</Card>
          ) : (
            <>
              {!data.summary.total && (
                <p role="status">
                  No matching tasks. Project-level hours and milestones can still appear.
                </p>
              )}
              <Charts data={data} rows={rows} bar={config.bar} />
              <Table
                title={employee ? "Employee detail" : "Project detail"}
                rows={rows}
                fields={config.fields}
              />
              {category === 1 &&
                (data.sprints.length ? (
                  <Table
                    title="Sprint velocity"
                    rows={data.sprints}
                    fields={["closed", "initial", "total", "velocity", "carry", "progress"]}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {data.filters.member || data.filters.priority || data.filters.status
                      ? "Clear member, priority and status filters to see team sprint velocity."
                      : "No sprints closed during this period."}
                  </p>
                ))}
              {category === 4 && (
                <Table title="Time by employee" rows={data.people} fields={config.fields} />
              )}
              {category === 2 && (
                <p className="text-sm">
                  Consider complexity, blockers and review outcomes alongside manager feedback.
                  Complexity and manager feedback are not recorded yet. No employee scores or
                  rankings are calculated.
                </p>
              )}
              <details className="rounded-lg border bg-card p-4 text-sm">
                <summary>Daily completions and metric notes</summary>
                <p className="my-3">
                  Rates use dated completions or recorded review decisions. A dash means no
                  denominator or no matching estimate and work log. Paired hours compare completed
                  estimates with assignee work through completion. Sprint velocity counts completed
                  top-level tasks at sprint close.
                </p>
                <Table
                  title="Completions by local date"
                  rows={data.daily.map((d) => ({ ...d, name: d.date }))}
                  fields={["completed"]}
                />
              </details>
            </>
          )}
        </>
      )}
    </section>
  );
}
