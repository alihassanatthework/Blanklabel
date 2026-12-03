import { DataTable, Notice, PageHead, StatusBadge } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, one, type SP } from "@/lib/server/kit";
import { bulkSubmissions } from "../actions";

interface Row { id: number; form: string; data: Record<string, string>; status: string; created_at: Date; ip: string | null }
export default async function Submissions({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("forms");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["created"], sort: "created", user, screen: "submissions" });
  const form = one(sp.form);
  const db = await getDb();
  const cnt = Object.fromEntries((await db.query<{ status: string; n: number }>("select status, count(*)::int n from form_submissions group by 1")).rows.map((r) => [r.status, r.n]));
  const where = [lp.status === "all" ? "s.status <> 'trash'" : "s.status = $1"]; const p: unknown[] = lp.status === "all" ? [] : [lp.status];
  if (form) { p.push(Number(form) || 0); where.push(`s.form_id = $${p.length}`); }
  if (lp.q) { p.push(likeOf(lp.q)); where.push(`s.data::text ilike $${p.length}`); }
  const w = where.join(" and ");
  const n = (await db.query<{ n: number }>(`select count(*)::int n from form_submissions s where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select s.id, f.name as form, s.data, s.status, s.created_at, s.ip from form_submissions s join forms f on f.id = s.form_id where ${w} order by s.created_at ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  const trash = lp.status === "trash";
  return (
    <div>
      <PageHead title="Form submissions" />
      <Notice sp={sp} />
      <DataTable<Row> base="/admin/forms/submissions" lp={lp} rows={rows} total={n} rowId={(r) => r.id} hiddenParams={{ form }} searchPlaceholder="Search entries"
        tabs={[{ key: "all", label: "All", count: (cnt.new ?? 0) + (cnt.read ?? 0) }, { key: "new", label: "New", count: cnt.new ?? 0 }, { key: "read", label: "Read", count: cnt.read ?? 0 }, { key: "spam", label: "Spam", count: cnt.spam ?? 0 }, { key: "trash", label: "Trash", count: cnt.trash ?? 0 }]}
        bulk={{ action: bulkSubmissions, ops: trash ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }] : [{ value: "read", label: "Mark read" }, { value: "spam", label: "Mark spam" }, { value: "trash", label: "Move to Trash" }] }}
        cols={[{ key: "form", label: "Form", fixed: true, render: (r) => r.form }, { key: "data", label: "Entry", render: (r) => <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">{Object.entries(r.data).slice(0, 8).map(([k, v]) => <><dt key={`k${k}`} className="text-ink-600">{k}</dt><dd key={`v${k}`} className="break-words">{String(v).slice(0, 200)}</dd></>)}</dl> },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> }, { key: "created", label: "Received", sort: "created", render: (r) => when(r.created_at) }]} />
    </div>
  );
}
