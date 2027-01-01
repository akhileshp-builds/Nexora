import {
  ResponsiveContainer,
  LineChart,
  BarChart,
  Line,
  Bar,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Card } from "@/components/ui/Card";
import { labels, display } from "../display";
const axis = {
  tick: { fontSize: 11, fill: "var(--muted-foreground)" },
  axisLine: false,
  tickLine: false,
};
const tip = {
  contentStyle: {
    background: "var(--surface)",
    borderColor: "var(--border)",
    borderRadius: "var(--radius)",
    color: "var(--foreground)",
  },
  itemStyle: { color: "var(--foreground)" },
  cursor: { fill: "var(--active)" },
};
const shades = [
  "var(--muted-foreground)",
  "var(--border)",
  "var(--accent)",
  "var(--foreground)",
  "var(--action)",
];
export default function Charts({ data, rows, bar }) {
  const series = data.workflow.map((s, i) => ({ ...s, fill: shades[i] }));
  const sample = rows.filter((r) => r[bar] != null).slice(0, 8);
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card className="min-w-0 p-5">
        <h2 className="font-semibold">Completion trend</h2>
        <p className="mb-4 text-xs text-muted-foreground">Tasks completed per local day</p>
        {data.daily.length ? (
          <ResponsiveContainer width="100%" height={186}>
            <LineChart data={data.daily} margin={{ right: 15, top: 8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis
                {...axis}
                dataKey="date"
                tickFormatter={(date) => date.slice(5)}
                minTickGap={24}
              />
              <YAxis {...axis} width={32} allowDecimals={false} />
              <Tooltip {...tip} />
              <Line
                type="linear"
                dataKey="completed"
                name="Completed"
                stroke="var(--action)"
                strokeWidth={2}
                dot={data.daily.length <= 31}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p>No elapsed days in this range.</p>
        )}
      </Card>
      <Card className="min-w-0 p-5">
        <h2 className="font-semibold">Current task mix</h2>
        <div className="flex flex-wrap items-center justify-around gap-2 pt-3">
          <div className="relative">
            <PieChart width={142} height={156}>
              <Pie
                data={series}
                nameKey="name"
                dataKey="value"
                innerRadius={54}
                outerRadius={65}
                stroke="var(--surface)"
                isAnimationActive={false}
              />
            </PieChart>
            <strong className="absolute inset-0 grid place-items-center text-xl">
              {data.summary.total}
            </strong>
          </div>
          <ul className="grid flex-1 gap-2 text-xs">
            {series.map((s) => (
              <li className="flex items-center gap-2 whitespace-nowrap" key={s.name}>
                <span className="size-2 rounded-full" style={{ background: s.fill }} />
                {s.name}
                <strong className="ml-auto">{s.value}</strong>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card className="min-w-0 p-5 lg:col-span-2">
        <h2 className="mb-3 font-semibold">{labels[bar]}</h2>
        {sample.length ? (
          <ResponsiveContainer width="100%" height={Math.max(105, 34 * sample.length + 32)}>
            <BarChart data={sample} layout="vertical" margin={{ right: 12 }}>
              <XAxis
                {...axis}
                type="number"
                allowDecimals={bar === "active" || bar === "progress"}
              />
              <YAxis
                {...axis}
                dataKey="name"
                type="category"
                width={105}
                interval={0}
                tickFormatter={(v) => (v.length > 15 ? v.slice(0, 14) + "…" : v)}
              />
              <Tooltip {...tip} formatter={(v) => display(bar, v)} />
              <Bar
                dataKey={bar}
                name={labels[bar]}
                fill="var(--action)"
                radius={[0, 4, 4, 0]}
                barSize={13}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted-foreground">No comparable records.</p>
        )}
        {rows.length > 8 && (
          <p className="text-xs text-muted-foreground">
            First eight available rows in alphabetical order. See all rows below.
          </p>
        )}
      </Card>
    </div>
  );
}
