import Link from "next/link";
import { Card, Field, Notice, PageHead, btn, btnGhost, field, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { one, type SP } from "@/lib/server/kit";
import { IMPORT_FIELDS, guessMap } from "@/lib/server/products-import";
import { importPreview, importRun } from "./actions";

const COLS = ["id", "sku", "name", "slug", "status", "category_id", "price", "options", "stock", "featured", "tags", "sale_pct", "description"];

export default async function ImportPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("products");
  const sp = await searchParams;
  const db = await getDb();
  const jobId = Number(one(sp.job)), doneId = Number(one(sp.done));
  const job = jobId ? (await db.query<{ payload: { headers: string[]; rows: string[][]; update: boolean } }>("select payload from jobs where id = $1 and name = 'import-products' and status = 'pending'", [jobId])).rows[0] : null;
  const done = doneId ? (await db.query<{ result: { created: number; updated: number; skipped: number; errors: { row: number; sku: string; error: string }[] } }>("select result from jobs where id = $1", [doneId])).rows[0] : null;
  const guess = job ? guessMap(job.payload.headers) : {};
  return (
    <div className="max-w-4xl space-y-5">
      <PageHead title="Import / export products"><Link href="/admin/products" className={btnGhost + " inline-flex items-center"}>← Products</Link></PageHead>
      <Notice sp={sp} />
      {done && (
        <Card title="Import report">
          <p className="text-sm">{done.result.created} created · {done.result.updated} updated · {done.result.skipped} skipped · {done.result.errors.length} errors</p>
          {done.result.errors.length > 0 && <table className="mt-3 w-full text-left text-sm"><thead><tr><th>Row</th><th>SKU</th><th>Problem</th></tr></thead><tbody>{done.result.errors.map((e, i) => <tr key={i}><td>{e.row}</td><td>{e.sku}</td><td className="text-danger">{e.error}</td></tr>)}</tbody></table>}
        </Card>
      )}
      {job ? (
        <Card title="Map columns">
          <form action={importRun} className="space-y-3">
            <input type="hidden" name="job" value={jobId} />
            <div className="grid gap-3 sm:grid-cols-2">
              {IMPORT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <select name={`map_${f.key}`} defaultValue={guess[f.key] ?? -1} className={input}><option value={-1}>— do not import —</option>{job.payload.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</select>
                </Field>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="update" defaultChecked={job.payload.update} /> Update existing products that have the same SKU</label>
            <div className="overflow-x-auto rounded border border-line text-xs"><table className="w-full"><thead className="bg-navy-50"><tr>{job.payload.headers.map((h, i) => <th key={i} className="px-2 py-1 text-left">{h}</th>)}</tr></thead><tbody>{job.payload.rows.slice(0, 8).map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="max-w-48 truncate px-2 py-1">{c}</td>)}</tr>)}</tbody></table></div>
            <p className="text-xs text-ink-600">Previewing 8 of {job.payload.rows.length} rows.</p>
            <button className={btn}>Run import</button>
          </form>
        </Card>
      ) : (
        <>
          <Card title="Import from CSV">
            <form action={importPreview} className="space-y-3">
              <input type="file" name="file" accept=".csv,text/csv" required className={field} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="update" defaultChecked /> Update existing products that have the same SKU</label>
              <button className={btn}>Upload and map columns</button>
            </form>
            <p className="mt-3 text-xs text-ink-600">Columns: {COLS.join(", ")}. Options use <code>label|quantity|price;label|quantity|price</code>. New products need a SKU, name, category id and a price or options.</p>
          </Card>
          <Card title="Export to CSV">
            <form action="/admin/products/export" method="get" className="space-y-3">
              <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm"><legend className="mb-1 font-semibold text-navy-900">Columns</legend>{COLS.map((c) => <label key={c} className="flex items-center gap-1"><input type="checkbox" name="col" value={c} defaultChecked /> {c}</label>)}</fieldset>
              <div className="flex flex-wrap gap-2"><select name="status" className={field}><option value="">Any status</option><option>published</option><option>draft</option><option>private</option></select><input name="cat" className={field} placeholder="Category id (optional)" /></div>
              <button className={btn}>Download CSV</button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
