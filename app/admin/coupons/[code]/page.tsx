import { notFound } from "next/navigation";
import { Card, Field, Notice, PageHead, btn, input, textarea } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { categories } from "@/lib/data/categories";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { saveCoupon } from "../actions";

const dt = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 16) : "");
const dollars = (c: number | null) => (c === null || c === undefined ? "" : (c / 100).toFixed(2));

export default async function CouponEdit({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<SP> }) {
  await requireStaff("promos");
  const { code } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const isNew = code === "new";
  const c = isNew ? null : (await db.query<Record<string, never>>("select * from promo_codes where code = $1", [code])).rows[0];
  if (!isNew && !c) notFound();
  const row = (c ?? {}) as Record<string, unknown>;
  const ids = (k: string) => (row[k] as string[] | undefined) ?? [];
  const skuOf = async (k: string) => (ids(k).length ? (await db.query<{ sku: string }>("select data->>'sku' as sku from products where id = any($1::text[])", [ids(k)])).rows.map((r) => r.sku).join(", ") : "");
  const cats = categories.filter((x) => !x.isGroup);
  const type = String(row.type ?? "percent");
  return (
    <div>
      <PageHead title={isNew ? "Add coupon" : `Coupon ${code}`} />
      <Notice sp={sp} />
      <form action={saveCoupon} className="grid max-w-3xl gap-5">
        <input type="hidden" name="original" value={isNew ? "" : code} />
        <Card title="General">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Coupon code"><input name="code" defaultValue={String(row.code ?? "")} readOnly={!isNew} className={input} required /></Field>
            <Field label="Description"><input name="description" defaultValue={String(row.description ?? "")} className={input} /></Field>
            <Field label="Discount type"><select name="type" defaultValue={type} className={input}><option value="percent">Percentage discount</option><option value="fixed">Fixed cart discount</option><option value="fixed_product">Fixed product discount (per item)</option><option value="free_shipping">Free shipping only</option></select></Field>
            <Field label="Amount" hint="Percent number, or dollars for fixed types"><input name="value" defaultValue={type === "percent" ? String(row.value ?? "") : dollars((row.value as number) ?? null)} className={input} /></Field>
            <Field label="Starts"><input type="datetime-local" name="starts" defaultValue={dt((row.starts_at as Date) ?? null)} className={input} /></Field>
            <Field label="Expires"><input type="datetime-local" name="ends" defaultValue={dt((row.ends_at as Date) ?? null)} className={input} /></Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="freeShip" defaultChecked={!!row.free_shipping} /> Also grant free shipping</label>
          <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={isNew ? true : !!row.active} /> Enabled</label>
        </Card>
        <Card title="Usage restrictions">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Minimum spend ($)"><input name="min" defaultValue={dollars((row.min_spend_cents as number) ?? null)} className={input} /></Field>
            <Field label="Maximum spend ($)"><input name="max" defaultValue={dollars((row.max_spend_cents as number) ?? null)} className={input} /></Field>
            <Field label="Products (SKUs, comma-separated)"><input name="skus" defaultValue={await skuOf("product_ids")} className={input} /></Field>
            <Field label="Exclude products (SKUs)"><input name="xskus" defaultValue={await skuOf("excluded_product_ids")} className={input} /></Field>
            <Field label="Product categories"><select name="cats" multiple size={6} defaultValue={ids("category_ids")} className={input}>{cats.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
            <Field label="Exclude categories"><select name="xcats" multiple size={6} defaultValue={ids("excluded_category_ids")} className={input}>{cats.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
            <Field label="Allowed emails" hint="Comma-separated; *@company.com allowed" className="sm:col-span-2"><textarea name="emails" rows={2} defaultValue={ids("allowed_emails").join(", ")} className={textarea} /></Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="nosale" defaultChecked={!!row.exclude_sale} /> Exclude sale items</label>
          <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name="individual" defaultChecked={!!row.individual_use} /> Individual use only (cannot combine with other offers)</label>
        </Card>
        <Card title="Usage limits">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Total uses"><input name="limit" type="number" min={0} defaultValue={String(row.usage_limit ?? "")} className={input} /></Field>
            <Field label="Uses per customer (email)"><input name="perUser" type="number" min={0} defaultValue={String(row.per_user_limit ?? "")} className={input} /></Field>
            <Field label="Limit items (fixed-product)"><input name="items" type="number" min={0} defaultValue={String(row.limit_items ?? "")} className={input} /></Field>
          </div>
          {!isNew && <p className="mt-3 text-sm text-ink-600">Used {String(row.used)} time(s). Customers: {ids("used_by").length ? [...new Set(ids("used_by"))].join(", ") : "none yet"}.</p>}
        </Card>
        <div><button className={btn}>Save coupon</button></div>
      </form>
    </div>
  );
}
