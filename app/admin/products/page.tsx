import { mediaSize } from "@/lib/utils";
import Link from "next/link";
import { Badge, DataTable, Notice, PageHead, QuickEdit, RowActions, StatusBadge, btn, field, input } from "@/components/admin/kit";
import { Confirm } from "@/components/admin/Confirm";
import { cents } from "@/components/admin/ui";
import { categories } from "@/lib/data/categories";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, one, screenPrefs, type SP } from "@/lib/server/kit";
import { leafOptions, type AdminProduct } from "@/lib/server/products";
import type { Product } from "@/types";
import { bulkProducts, duplicateProduct, quickEditProduct, runScheduleNow, toggleFeatured } from "./actions";

interface Row { id: string; sku: string; slug: string; status: string; data: Product; admin: AdminProduct; updated_at: Date; on_hand: number | null; reserved: number | null; safety: number | null; low: number | null; tags: string | null }

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("products");
  const sp = await searchParams;
  const lp = listParams(sp, { perPage: 20, sorts: ["name", "sku", "price", "date", "stock"], sort: "date", user, screen: "products" });
  const cat = one(sp.cat), type = one(sp.type), stock = one(sp.stock);
  const db = await getDb();
  const counts = Object.fromEntries((await db.query<{ status: string; n: number }>("select status, count(*)::int as n from products group by status")).rows.map((r) => [r.status, r.n]));
  const all = Object.entries(counts).filter(([s]) => s !== "trash").reduce((n, [, c]) => n + c, 0);
  const where = [lp.status === "all" ? "p.status <> 'trash'" : "p.status = $1"]; const params: unknown[] = lp.status === "all" ? [] : [lp.status];
  if (lp.q) { params.push(likeOf(lp.q)); where.push(`(p.sku ilike $${params.length} or p.data->>'name' ilike $${params.length} or p.id ilike $${params.length} or p.slug ilike $${params.length} or p.data->>'material' ilike $${params.length} or p.data->>'format' ilike $${params.length} or (p.data->>'widthIn' || 'x' || (p.data->>'lengthIn')) ilike $${params.length} or p.data->>'printers' ilike $${params.length})`); }
  if (cat) { params.push(cat); where.push(`p.category_id = $${params.length}`); }
  if (type) { params.push(type); where.push(`coalesce(p.admin->>'type','simple') = $${params.length}`); }
  if (stock === "out") where.push("coalesce(i.on_hand - i.reserved - i.safety_stock, 0) <= 0");
  if (stock === "low") where.push("i.on_hand - i.reserved - i.safety_stock between 1 and i.low_stock_threshold");
  if (stock === "in") where.push("i.on_hand - i.reserved - i.safety_stock > i.low_stock_threshold");
  const order = { name: "p.data->>'name'", sku: "p.sku", price: "(p.data->'tiers'->0->>'unitPrice')::numeric * (p.data->'tiers'->0->>'minQty')::numeric", date: "p.updated_at", stock: "i.on_hand" }[lp.sort];
  const from = "from products p left join inventory i on i.sku = p.sku";
  const total = (await db.query<{ n: number }>(`select count(*)::int as n ${from} where ${where.join(" and ")}`, params)).rows[0].n;
  const rows = (await db.query<Row>(
    `select p.id, p.sku, p.slug, p.status, p.data, p.admin, p.updated_at, i.on_hand, i.reserved, i.safety_stock as safety, i.low_stock_threshold as low,
            (select string_agg(t.name, ', ' order by t.name) from object_terms o join terms t on t.id = o.term_id where o.object_type = 'product' and o.object_id = p.id and t.taxonomy = 'product_tag') as tags
       ${from} where ${where.join(" and ")} order by ${order} ${lp.dir} nulls last limit ${lp.perPage} offset ${lp.offset}`, params)).rows;
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const trash = lp.status === "trash";
  const keep = { cat, type, stock };
  const tabs = [{ key: "all", label: "All", count: all }, ...["published", "draft", "pending", "private", "scheduled", "archived", "trash"].filter((s) => counts[s]).map((s) => ({ key: s, label: s[0].toUpperCase() + s.slice(1), count: counts[s] }))];
  const back = "/admin/products";
  return (
    <div>
      <PageHead title="Products" add={{ href: "/admin/products/new" }}>
        <Link href="/admin/products/import" className={`${field} inline-flex items-center`}>Import</Link>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin/products/export" className={`${field} inline-flex items-center`}>Export CSV</a>
        <form action={runScheduleNow}><button className={`${field}`} title="Publish due scheduled products and apply sales now">Run schedule</button></form>
      </PageHead>
      <Notice sp={sp} />
      <DataTable<Row>
        base="/admin/products" lp={lp} rows={rows} total={total} rowId={(r) => r.id} screen="products" hidden={screenPrefs(user, "products").hidden} tabs={tabs} hiddenParams={keep} searchPlaceholder="Search products"
        bulk={{ action: bulkProducts, arg: { placeholder: "Value (%, stock, category id)", list: leafOptions().map((c) => ({ value: c.id, label: c.name })) }, ops: trash ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }] : [
          { value: "trash", label: "Move to Trash" }, { value: "published", label: "Set Published" }, { value: "draft", label: "Set Draft" }, { value: "private", label: "Set Private" }, { value: "pending", label: "Set Pending" },
          { value: "feature", label: "Mark featured" }, { value: "unfeature", label: "Remove featured" }, { value: "price_pct", label: "Change prices by % (value)" }, { value: "sale_pct", label: "Put on sale % (value, 0 = end)" },
          { value: "category", label: "Move to category (value)" }, { value: "stock", label: "Set stock (value)" }] }}
        filters={<>
          <select name="cat" defaultValue={cat} className={field} aria-label="Category"><option value="">All categories</option>{leafOptions().map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select name="type" defaultValue={type} className={field} aria-label="Type"><option value="">All types</option>{["simple", "variable", "grouped", "external"].map((t) => <option key={t} value={t}>{t}</option>)}</select>
          <select name="stock" defaultValue={stock} className={field} aria-label="Stock"><option value="">Any stock</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
        </>}
        cols={[
          { key: "img", label: "", fixed: true, render: (r) => (r.data.images?.[0] ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={mediaSize(r.data.images[0], "thumb")} alt="" className="size-10 rounded object-cover" /> : <span className="block size-10 rounded bg-navy-50" />) },
          { key: "name", label: "Name", sort: "name", fixed: true, render: (r) => (
            <div>
              <Link href={`/admin/products/${r.id}`} className="font-semibold text-navy-900 hover:underline">{r.data.name}</Link>{r.admin.type && r.admin.type !== "simple" && <Badge tone="blue">{r.admin.type}</Badge>}
              <RowActions>
                <span>ID: {r.id}</span>
                <Link href={`/admin/products/${r.id}`}>Edit</Link>
                {!trash && (
                  <QuickEdit>
                    <form action={quickEditProduct} className="grid gap-2 sm:grid-cols-2">
                      <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
                      <input name="name" defaultValue={r.data.name} className={input} aria-label="Name" /><input name="slug" defaultValue={r.slug} className={input} aria-label="Slug" />
                      <select name="status" defaultValue={r.status} className={input} aria-label="Status">{["draft", "pending", "private", "published"].map((s) => <option key={s}>{s}</option>)}</select>
                      <select name="category_id" defaultValue={r.data.categoryId} className={input} aria-label="Category">{leafOptions().map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                      <label className="text-xs">First option price $<input name="price" type="number" step="0.01" defaultValue={r.data.tiers[0] ? Math.round((r.admin.basePrices?.[0] ?? r.data.tiers[0].unitPrice) * r.data.tiers[0].minQty * 100) / 100 : ""} className={input} /></label>
                      <label className="text-xs">Stock<input name="stock" type="number" min={0} defaultValue={r.on_hand ?? 0} className={input} /></label>
                      <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="featured" defaultChecked={r.admin.featured ?? r.data.bestSeller} /> Featured</label>
                      <button className={btn}>Update</button>
                    </form>
                  </QuickEdit>
                )}
                {trash ? null : <><Link href={`/product/${r.slug}`} target="_blank">View</Link>
                  <form action={duplicateProduct}><input type="hidden" name="id" value={r.id} /><button>Duplicate</button></form>
                  <form action={bulkProducts}><input type="hidden" name="back" value={back} /><input type="hidden" name="op" value="trash" /><input type="hidden" name="ids" value={r.id} /><Confirm message="Move this product to Trash?" className="text-danger">Trash</Confirm></form></>}
              </RowActions>
            </div>
          ) },
          { key: "sku", label: "SKU", sort: "sku", render: (r) => r.sku },
          { key: "stock", label: "Stock", sort: "stock", render: (r) => { const avail = (r.on_hand ?? 0) - (r.reserved ?? 0) - (r.safety ?? 0); return avail <= 0 ? <Badge tone="red">Out of stock</Badge> : avail <= (r.low ?? 25) ? <Badge tone="amber">Low ({avail})</Badge> : <Badge tone="green">In stock ({avail})</Badge>; } },
          { key: "price", label: "Price", sort: "price", render: (r) => { const t = r.data.tiers[0]; if (!t) return "–"; const cur = t.unitPrice * t.minQty, reg = (r.admin.basePrices?.[0] ?? t.unitPrice) * t.minQty; return r.data.onSale ? <span><s className="text-ink-600">{cents(Math.round(reg * 100))}</s> <strong className="text-danger">{cents(Math.round(cur * 100))}</strong></span> : cents(Math.round(cur * 100)); } },
          { key: "cat", label: "Category", render: (r) => catName.get(r.data.categoryId) ?? r.data.categoryId },
          { key: "tags", label: "Tags", render: (r) => r.tags ?? "–" },
          { key: "feat", label: "★", render: (r) => <form action={toggleFeatured}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><button aria-label="Toggle featured" className={(r.admin.featured ?? r.data.bestSeller) ? "text-amber-500" : "text-line"}>★</button></form> },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          { key: "date", label: "Modified", sort: "date", render: (r) => new Date(r.updated_at).toLocaleDateString("en-US") },
        ]}
      />
    </div>
  );
}
