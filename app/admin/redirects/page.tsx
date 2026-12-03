import Link from "next/link";
import { Card, DataTable, Field, Notice, PageHead, StatusBadge, btn, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, type SP } from "@/lib/server/kit";
import { bulkRedirects, importRedirects, saveRedirectRule } from "./actions";

interface Row { from_path: string; to_path: string; code: number; hits: number; is_regex: boolean; note: string }
export default async function Redirects({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("content");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["from", "hits", "code"], sort: "hits", user, screen: "redirects" });
  const db = await getDb();
  const p: unknown[] = []; const where = ["true"];
  if (lp.q) { p.push(likeOf(lp.q)); where.push("(from_path ilike $1 or to_path ilike $1)"); }
  const w = where.join(" and ");
  const n = (await db.query<{ n: number }>(`select count(*)::int n from redirects where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select from_path, to_path, code, hits, is_regex, note from redirects where ${w} order by ${{ from: "from_path", hits: "hits", code: "code" }[lp.sort]} ${lp.dir}, from_path limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  return (
    <div>
      <PageHead title="Redirects"><Link className="text-sm text-navy-700 hover:underline" href="/admin/redirects/404">404 log</Link></PageHead>
      <Notice sp={sp} />
      <p className="mb-3 max-w-3xl text-sm text-ink-600">Old WordPress/WooCommerce URLs → new pages. A plain path also covers everything beneath it. Regex rules can reuse groups in the destination ($1).</p>
      <DataTable<Row> base="/admin/redirects" lp={lp} rows={rows} total={n} rowId={(r) => r.from_path} searchPlaceholder="Search redirects"
        bulk={{ action: bulkRedirects, ops: [{ value: "301", label: "Make 301 (permanent)" }, { value: "302", label: "Make 302 (temporary)" }, { value: "reset", label: "Reset hit counters" }, { value: "delete", label: "Delete" }] }}
        cols={[{ key: "from", label: "From", sort: "from", fixed: true, render: (r) => <span className="font-mono text-xs">{r.from_path} {r.is_regex && <StatusBadge status="regex" />}</span> }, { key: "to", label: "To", render: (r) => <span className="font-mono text-xs">{r.to_path}</span> },
          { key: "code", label: "Type", sort: "code", render: (r) => r.code }, { key: "hits", label: "Hits", sort: "hits", render: (r) => r.hits }]} />
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card title="Add redirect"><form action={saveRedirectRule} className="space-y-3">
          <Field label="From"><input name="from" className={input} placeholder="/old-page  or  ^/product/(.*)$" /></Field><Field label="To"><input name="to" className={input} placeholder="/new-page  or  /shop/$1" /></Field>
          <div className="flex gap-3"><select name="code" className={input}><option value="301">301 permanent</option><option value="302">302 temporary</option></select><label className="flex items-center gap-2 text-sm whitespace-nowrap"><input type="checkbox" name="regex" /> Regex</label></div>
          <Field label="Note"><input name="note" className={input} /></Field><button className={btn}>Save redirect</button></form></Card>
        <Card title="Import CSV (from,to,code)"><form action={importRedirects} className="space-y-3"><input type="file" name="file" accept=".csv,text/csv" className="text-sm" /><textarea name="csv" rows={4} className="w-full rounded-[8px] border border-line p-2 text-sm" placeholder="/old,/new,301" /><button className={btn}>Import</button></form></Card>
      </div>
    </div>
  );
}
