import { Card, DataTable, Notice, PageHead, btnGhost, field } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, one, type SP } from "@/lib/server/kit";
import { bulkLogs } from "../actions";

interface Row { id: number; level: string; source: string; message: string; context: unknown; at: Date }
export default async function Logs({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("tools");
  const sp = await searchParams;
  const lp = listParams(sp, { user, screen: "logs", perPage: 50 });
  const level = one(sp.level);
  const db = await getDb();
  const where = ["true"]; const p: unknown[] = [];
  if (level) { p.push(level); where.push(`level = $${p.length}`); }
  if (lp.q) { p.push(likeOf(lp.q)); where.push(`(message ilike $${p.length} or source ilike $${p.length})`); }
  const w = where.join(" and ");
  const n = (await db.query<{ n: number }>(`select count(*)::int n from app_logs where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select * from app_logs where ${w} order by at desc limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  return (
    <div><PageHead title="Logs"><form action={bulkLogs}><input type="hidden" name="level" value={level} /><button className={btnGhost}>Clear {level || "all"}</button></form></PageHead><Notice sp={sp} />
      <DataTable<Row> base="/admin/tools/logs" lp={lp} rows={rows} total={n} rowId={(r) => r.id} hiddenParams={{ level }} searchPlaceholder="Search logs"
        filters={<select name="level" defaultValue={level} className={field} aria-label="Level"><option value="">All levels</option><option>error</option><option>warn</option><option>info</option></select>}
        cols={[{ key: "at", label: "Time", fixed: true, render: (r) => when(r.at) }, { key: "level", label: "Level", render: (r) => <span className={r.level === "error" ? "font-semibold text-danger" : r.level === "warn" ? "text-amber-700" : ""}>{r.level}</span> }, { key: "source", label: "Source", render: (r) => r.source }, { key: "msg", label: "Message", render: (r) => <div><p>{r.message}</p>{r.context ? <pre className="mt-1 max-w-xl overflow-auto text-xs text-ink-600">{JSON.stringify(r.context)}</pre> : null}</div> }]} />
      <Card className="mt-4"><p className="text-sm text-ink-600">Errors from checkout, payments, email delivery and scheduled actions are recorded here. Retention is set under Store settings → Accounts &amp; privacy.</p></Card>
    </div>
  );
}
