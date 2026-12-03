import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHead, btnGhost, field } from "@/components/admin/kit";
import { cents } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { one, type SP } from "@/lib/server/kit";
import { REPORT_TYPES, buildReport } from "@/lib/server/reports";
import { range } from "@/lib/server/report-range";
import { Bars } from "@/components/admin/Bars";

const fmt = (n: number, m?: boolean) => (m ? cents(n) : n.toLocaleString("en-US"));
const delta = (cur: number, prev?: number) => (prev === undefined ? null : prev === 0 ? (cur ? "new" : "0%") : `${cur >= prev ? "+" : ""}${(((cur - prev) / prev) * 100).toFixed(1)}%`);

export default async function ReportPage({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<SP> }) {
  await requireStaff("reports");
  const { type } = await params;
  const sp = await searchParams;
  if (!REPORT_TYPES[type]) notFound();
  const { from, to, preset } = range(sp);
  const group = (["day", "week", "month"].includes(one(sp.group)) ? one(sp.group) : "day") as "day" | "week" | "month";
  const compare = one(sp.compare) === "1";
  const r = (await buildReport(type, from, to, group, compare))!;
  const qs = new URLSearchParams({ range: preset, ...(one(sp.from) ? { from: one(sp.from) } : {}), ...(one(sp.to) ? { to: one(sp.to) } : {}), group, ...(compare ? { compare: "1" } : {}) });
  return (
    <div>
      <PageHead title={`Reports: ${REPORT_TYPES[type]}`}><a className={btnGhost} href={`/admin/reports/${type}/export?${qs}`}>Export CSV</a></PageHead>
      <nav className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">{Object.entries(REPORT_TYPES).map(([k, l]) => <Link key={k} href={`/admin/reports/${k}?${qs}`} className={k === type ? "font-bold" : "text-navy-700 hover:underline"}>{l}</Link>)}</nav>
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <select name="range" defaultValue={preset} className={field} aria-label="Range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom</option></select>
        <input type="date" name="from" defaultValue={one(sp.from)} className={field} aria-label="From" /><input type="date" name="to" defaultValue={one(sp.to)} className={field} aria-label="To" />
        <select name="group" defaultValue={group} className={field} aria-label="Group by"><option value="day">By day</option><option value="week">By week</option><option value="month">By month</option></select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="compare" value="1" defaultChecked={compare} /> Compare to previous period</label><button className={btnGhost}>Apply</button>
      </form>
      {r.summary.length > 0 && <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{r.summary.map((s) => <Card key={s.label}><p className="text-sm text-ink-600">{s.label}</p><p className="text-2xl font-bold tabular-nums">{fmt(s.value, s.money)}</p>{compare && delta(s.value, s.prev) && <p className="text-xs text-ink-600">{delta(s.value, s.prev)} vs previous ({fmt(s.prev ?? 0, s.money)})</p>}</Card>)}</div>}
      {r.chart && <Card title={r.chart.label} className="mb-4"><Bars labels={r.chart.labels} values={r.chart.values} money={r.chart.money} /></Card>}
      {r.note && <p className="mb-3 text-sm text-ink-600">{r.note}</p>}
      <Card><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600">{r.cols.map((c) => <th key={c.label} className="py-1.5 pr-3">{c.label}</th>)}</tr></thead>
        <tbody>{r.rows.length === 0 && <tr><td colSpan={r.cols.length} className="py-6 text-ink-600">No data for this period.</td></tr>}
          {r.rows.map((row, i) => <tr key={i} className="border-b border-line">{row.map((v, j) => <td key={j} className="py-1.5 pr-3 tabular-nums">{r.cols[j].money && typeof v === "number" ? cents(v) : v}</td>)}</tr>)}</tbody></table></div></Card>
    </div>
  );
}
