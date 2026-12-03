import { Card, DataTable, Field, Notice, PageHead, StatusBadge, btn, input, textarea } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, type SP } from "@/lib/server/kit";
import { addSubscribers, bulkSubscribers, sendCampaign } from "./actions";

interface Row { id: number; email: string; status: string; source: string; created_at: Date }
export default async function Subscribers({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("promos");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["email", "created"], sort: "created", user, screen: "subscribers" });
  const db = await getDb();
  const c = (await db.query<{ a: number; s: number; u: number }>("select count(*)::int a, count(*) filter (where status='subscribed')::int s, count(*) filter (where status='unsubscribed')::int u from subscribers")).rows[0];
  const where = ["true"]; const p: unknown[] = [];
  if (lp.status !== "all") { p.push(lp.status); where.push(`status = $${p.length}`); }
  if (lp.q) { p.push(likeOf(lp.q)); where.push(`email ilike $${p.length}`); }
  const w = where.join(" and ");
  const n = (await db.query<{ n: number }>(`select count(*)::int n from subscribers where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select * from subscribers where ${w} order by ${lp.sort === "email" ? "email" : "created_at"} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  return (
    <div>
      <PageHead title="Newsletter subscribers">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin/subscribers/export" className="text-sm text-navy-700 hover:underline">Export CSV</a>
      </PageHead>
      <Notice sp={sp} />
      <DataTable<Row> base="/admin/subscribers" lp={lp} rows={rows} total={n} rowId={(r) => r.id} searchPlaceholder="Search email"
        tabs={[{ key: "all", label: "All", count: c.a }, { key: "subscribed", label: "Subscribed", count: c.s }, { key: "unsubscribed", label: "Unsubscribed", count: c.u }]}
        bulk={{ action: bulkSubscribers, ops: [{ value: "unsub", label: "Unsubscribe" }, { value: "resub", label: "Resubscribe" }, { value: "delete", label: "Delete" }] }}
        cols={[{ key: "email", label: "Email", sort: "email", fixed: true, render: (r) => r.email }, { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> }, { key: "source", label: "Source", render: (r) => r.source }, { key: "created", label: "Joined", sort: "created", render: (r) => when(r.created_at) }]} />
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card title="Send a newsletter"><form action={sendCampaign} className="space-y-3"><Field label="Subject"><input name="subject" className={input} /></Field><Field label="Message (plain text)"><textarea name="body" rows={6} className={textarea} /></Field><button className={btn}>Send to {c.s} subscriber(s)</button></form></Card>
        <Card title="Add subscribers"><form action={addSubscribers} className="space-y-3"><Field label="Emails (one per line or comma-separated)"><textarea name="emails" rows={6} className={textarea} /></Field><button className={btn}>Add</button></form></Card>
      </div>
    </div>
  );
}
