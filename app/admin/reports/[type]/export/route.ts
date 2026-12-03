import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/server/auth";
import { toCsv } from "@/lib/server/csv";
import { buildReport } from "@/lib/server/reports";
import { range } from "@/lib/server/report-range";

export async function GET(req: Request, ctx: { params: Promise<{ type: string }> }) {
  await requireStaff("reports");
  const { type } = await ctx.params;
  const u = new URL(req.url);
  const sp = Object.fromEntries(u.searchParams);
  const { from, to } = range(sp);
  const g = (["day", "week", "month"].includes(sp.group) ? sp.group : "day") as "day" | "week" | "month";
  const r = await buildReport(type, from, to, g, false);
  if (!r) notFound();
  const rows = r.rows.map((row) => row.map((v, j) => (r.cols[j].money && typeof v === "number" ? (v / 100).toFixed(2) : v)));
  return new Response(toCsv(r.cols.map((c) => c.label), rows), { headers: { "content-type": "text/csv", "content-disposition": `attachment; filename="report-${type}.csv"` } });
}
