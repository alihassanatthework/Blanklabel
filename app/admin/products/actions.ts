"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { categoryById } from "@/lib/data/categories";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, idsFrom, slugify, str } from "@/lib/server/kit";
import { setStock, syncTerms, withSale, type AdminProduct } from "@/lib/server/products";
import type { Product } from "@/types";

const LIST = "/admin/products";
const done = () => { revalidateTag("catalog"); revalidatePath(LIST); };

function parseTiers(fd: FormData): { tiers: Product["tiers"]; base: number[]; hidden: Product["tiers"]; error?: string } {
  const n = Math.min(40, Math.max(0, Number(fd.get("tier_count")) || 0));
  const rows: { label: string; qty: number; price: number; on: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const qty = Math.trunc(Number(fd.get(`t${i}_qty`))), price = Number(fd.get(`t${i}_price`));
    if (!(qty >= 1) || !(price > 0) || price > 1_000_000) return { tiers: [], base: [], hidden: [], error: `Option ${i + 1}: enter a quantity and a price.` };
    rows.push({ label: str(fd, `t${i}_label`, 80) || `${qty}`, qty, price, on: fd.get(`t${i}_on`) === "on" });
  }
  rows.sort((a, b) => a.qty - b.qty);
  const on = rows.filter((r) => r.on);
  if (!on.length) return { tiers: [], base: [], hidden: [], error: "Enable at least one option." };
  const mk = (r: (typeof rows)[number]) => ({ minQty: r.qty, unitPrice: r.price / r.qty, label: r.label });
  return { tiers: on.map(mk), base: on.map((r) => r.price / r.qty), hidden: rows.filter((r) => !r.on).map(mk) };
}

export async function saveProductFull(fd: FormData) {
  const user = await requireStaff("products");
  const db = await getDb();
  const existingId = str(fd, "id", 80);
  const back = existingId ? `${LIST}/${existingId}` : `${LIST}/new`;
  const name = str(fd, "name", 200);
  if (!name) flash(back, "Enter a product name.", "error");
  const sku = str(fd, "sku", 60);
  if (!sku) flash(back, "Enter a SKU.", "error");
  const tt = parseTiers(fd);
  if (tt.error) flash(back, tt.error, "error");

  const prev = existingId ? (await db.query<{ data: Product; admin: AdminProduct; sku: string; status: string }>("select data, admin, sku, status from products where id = $1", [existingId])).rows[0] : undefined;
  if (existingId && !prev) flash(LIST, "Product not found.", "error");

  const catId = str(fd, "category_id", 60) || prev?.data.categoryId || "";
  const cat = categoryById(catId);
  if (!cat || cat.isGroup) flash(back, "Choose a category.", "error");
  const slug = slugify(str(fd, "slug", 120) || name);
  const features = str(fd, "features", 4000).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

  // Attributes (custom + global). Visible ones also appear in the specs table.
  const attrNames = fd.getAll("attr_name").map(String), attrVals = fd.getAll("attr_values").map(String);
  const attrVisible = new Set(fd.getAll("attr_visible").map(String)), attrVar = new Set(fd.getAll("attr_variation").map(String));
  const attributes = attrNames.map((n, i) => ({ name: n.trim().slice(0, 60), values: (attrVals[i] ?? "").split("|").map((v) => v.trim()).filter(Boolean), visible: attrVisible.has(String(i)), variation: attrVar.has(String(i)) })).filter((a) => a.name);
  const specs: Record<string, string> = { ...(prev?.data.specs ?? {}) };
  for (const a of prev?.admin.attributes ?? []) delete specs[a.name];
  for (const a of attributes) if (a.visible && a.values.length) specs[a.name] = a.values.join(", ");

  const imageId = Number(fd.get("image_id")) || null;
  const gallery = str(fd, "gallery", 400).split(",").map(Number).filter(Boolean);
  const images = [imageId, ...gallery].filter((x): x is number => !!x).map((id) => `/media/${id}`); // originals (full quality); cards/thumbnails pick a smaller size via mediaSize()

  const seo: Record<string, unknown> = {};
  for (const k of ["title", "description", "focus", "canonical", "ogTitle", "ogDescription", "ogImage"]) { const v = str(fd, `seo_${k}`, 400); if (v) seo[k] = v; }
  if (bool(fd, "seo_noindex")) seo.noindex = true;
  const faqs = str(fd, "faqs", 8000).split(/\r?\n\s*\r?\n/).map((b) => b.trim().split(/\r?\n/)).filter((l) => l.length > 1 && l[0].trim())
    .map(([q, ...a]) => ({ q: q.trim().slice(0, 200), a: a.join(" ").trim().slice(0, 1200) })).filter((f) => f.a).slice(0, 20);

  const sale = Number(fd.get("sale_pct")) > 0 ? { pct: Math.min(95, Number(fd.get("sale_pct"))), from: str(fd, "sale_from", 12), to: str(fd, "sale_to", 12) } : undefined;
  const admin: AdminProduct = {
    ...(prev?.admin ?? {}),
    type: (["simple", "variable", "grouped", "external"].includes(str(fd, "type", 12)) ? str(fd, "type", 12) : "simple") as AdminProduct["type"],
    virtual: bool(fd, "virtual"), downloadable: bool(fd, "downloadable"),
    files: str(fd, "files", 2000).split(/\r?\n/).map((l) => { const [n, ...u] = l.split("|"); return u.length ? { name: n.trim(), url: u.join("|").trim() } : { name: n.trim(), url: n.trim() }; }).filter((f) => f.url),
    downloadLimit: Number(fd.get("download_limit")) || 0, downloadExpiry: Number(fd.get("download_expiry")) || 0,
    taxStatus: (str(fd, "tax_status", 10) || "taxable") as AdminProduct["taxStatus"], taxClass: str(fd, "tax_class", 40),
    soldIndividually: bool(fd, "sold_individually"), backorders: (str(fd, "backorders", 8) || "no") as AdminProduct["backorders"], manageStock: bool(fd, "manage_stock"),
    weight: str(fd, "weight", 20), dims: { l: str(fd, "dim_l", 10), w: str(fd, "dim_w", 10), h: str(fd, "dim_h", 10) }, shippingClass: str(fd, "shipping_class", 40),
    crossSellIds: str(fd, "cross_sells", 600).split(",").map((s) => s.trim()).filter(Boolean),
    groupedIds: str(fd, "grouped", 600).split(",").map((s) => s.trim()).filter(Boolean),
    externalUrl: str(fd, "external_url", 300), buttonText: str(fd, "button_text", 60), purchaseNote: str(fd, "purchase_note", 1000),
    reviewsEnabled: bool(fd, "reviews_enabled"), visibility: (str(fd, "visibility", 10) || "visible") as AdminProduct["visibility"],
    featured: bool(fd, "featured"), password: str(fd, "password", 60),
    attributes, image: imageId, gallery, sale, basePrices: tt.base, hiddenTiers: tt.hidden, seo, faqs,
  };

  const base: Product = prev?.data ?? {
    id: "", sku, slug, name, shortName: name, categoryId: catId, format: cat!.format, material: (cat!.material ?? "direct-thermal") as Product["material"],
    widthIn: 4, lengthIn: 6, coreIn: null, labelsPerUnit: 1, unitName: "case", optionName: "Quantity", printers: [], tiers: [], uses: [], description: "", features: [],
    specs: {}, badges: [], bestSeller: false, rating: 0, reviewCount: 0, isDemoPrice: false, assumed: false, relatedIds: [], sortRank: 9999, createdAt: new Date().toISOString(), images: [],
  } as unknown as Product;
  const num = (k: string, d: number) => { const v = Number(fd.get(k)); return Number.isFinite(v) && v > 0 ? v : d; };
  const upsells = str(fd, "upsells", 600).split(",").map((s) => s.trim()).filter(Boolean);
  let data: Product = {
    ...base, sku, slug, name, shortName: str(fd, "short_name", 80) || name, categoryId: catId, format: cat!.format, material: (cat!.material ?? base.material) as Product["material"],
    description: str(fd, "description", 4000), details: str(fd, "details", 20000) || undefined, features, specs,
    widthIn: num("width_in", base.widthIn), lengthIn: num("length_in", base.lengthIn), labelsPerUnit: Math.trunc(num("labels_per_unit", base.labelsPerUnit)),
    unitName: str(fd, "unit_name", 20) || base.unitName, optionName: str(fd, "option_name", 40) || base.optionName,
    relatedIds: upsells, sortRank: Math.trunc(Number(fd.get("menu_order")) || base.sortRank), bestSeller: admin.featured ?? false,
    tiers: tt.tiers, images: images.length ? images : undefined,
  };
  data = withSale({ ...data, id: base.id }, admin);

  let status = str(fd, "status", 12);
  if (!["draft", "pending", "private", "scheduled", "published"].includes(status)) status = "draft";
  if (admin.visibility === "hidden" && status === "published") status = "private";
  const publishAt = str(fd, "publish_at", 30);
  if (status === "scheduled" && !publishAt) flash(back, "Pick a date and time to schedule publishing.", "error");

  const id = existingId || `p-${slug}`.slice(0, 70);
  data.id = id;
  try {
    await db.tx(async (t) => {
      if (existingId) {
        if (prev!.sku !== sku) await t.query("update inventory set sku = $2 where sku = $1", [prev!.sku, sku]).catch(() => {});
        await t.query(`update products set sku=$2, slug=$3, category_id=$4, status=$5, data=$6::jsonb, admin=$7::jsonb, publish_at=$8, updated_at=now() where id=$1`, [id, sku, slug, catId, status, JSON.stringify(data), JSON.stringify(admin), status === "scheduled" ? publishAt : null]);
      } else {
        await t.query(`insert into products(id, sku, slug, category_id, status, data, admin, publish_at) values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8)`, [id, sku, slug, catId, status, JSON.stringify(data), JSON.stringify(admin), status === "scheduled" ? publishAt : null]);
        await t.query("insert into inventory(sku, on_hand) values($1,0) on conflict do nothing", [sku]);
      }
      await syncTerms("product", id, "product_tag", str(fd, "tags", 600).split(","), t);
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    flash(back, /unique|duplicate/i.test(msg) ? "That SKU or URL slug is already used by another product." : "Could not save the product.", "error");
  }
  if (bool(fd, "manage_stock") && str(fd, "stock", 12) !== "") await setStock(null, sku, Math.max(0, Math.trunc(Number(fd.get("stock")) || 0)), user.id, "Product editor");
  await db.query("update inventory set low_stock_threshold = $2 where sku = $1", [sku, Math.max(0, Math.trunc(Number(fd.get("low_stock")) || 25))]);
  await audit(user.id, existingId ? "product.update" : "product.create", "product", id, prev ? { status: prev.status, tiers: prev.data.tiers } : undefined, { status, tiers: data.tiers });
  done();
  flash(`${LIST}/${id}`, existingId ? "Product updated." : "Product created.");
}

/** Quick edit row: name, slug, sku, status, category, featured, first-option price, stock. */
export async function quickEditProduct(fd: FormData) {
  const user = await requireStaff("products");
  const id = str(fd, "id", 80), back = str(fd, "back", 300) || LIST;
  const db = await getDb();
  const prev = (await db.query<{ data: Product; admin: AdminProduct; sku: string }>("select data, admin, sku from products where id = $1", [id])).rows[0];
  if (!prev) flash(back, "Product not found.", "error");
  const admin: AdminProduct = { ...prev.admin, featured: bool(fd, "featured") };
  let data: Product = { ...prev.data, name: str(fd, "name", 200) || prev.data.name, slug: slugify(str(fd, "slug", 120) || prev.data.slug), bestSeller: admin.featured ?? false };
  const price = Number(fd.get("price"));
  if (price > 0 && data.tiers[0]) {
    const base = [...(admin.basePrices ?? data.tiers.map((t) => t.unitPrice))];
    base[0] = price / data.tiers[0].minQty;
    admin.basePrices = base;
    data = { ...data, tiers: data.tiers.map((t, i) => ({ ...t, unitPrice: base[i] })) };
  }
  data = withSale(data, admin);
  const status = ["draft", "pending", "private", "published"].includes(str(fd, "status", 12)) ? str(fd, "status", 12) : "draft";
  const cat = categoryById(str(fd, "category_id", 60));
  if (cat && !cat.isGroup) data = { ...data, categoryId: cat.id, format: cat.format, material: (cat.material ?? data.material) as Product["material"] };
  try {
    await db.query("update products set slug=$2, status=$3, data=$4::jsonb, admin=$5::jsonb, category_id=$6, updated_at=now() where id=$1", [id, data.slug, status, JSON.stringify(data), JSON.stringify(admin), data.categoryId]);
  } catch { flash(back, "That URL slug is already used.", "error"); }
  if (str(fd, "stock", 12) !== "") await setStock(null, prev.sku, Math.max(0, Math.trunc(Number(fd.get("stock")) || 0)), user.id, "Quick edit");
  await audit(user.id, "product.quick-edit", "product", id);
  done();
  flash(back, "Product updated.");
}

export async function toggleFeatured(fd: FormData) {
  const user = await requireStaff("products");
  const id = str(fd, "id", 80), back = str(fd, "back", 300) || LIST;
  const db = await getDb();
  await db.query(`update products set admin = jsonb_set(admin, '{featured}', to_jsonb(not coalesce((admin->>'featured')::boolean, false))), data = jsonb_set(data, '{bestSeller}', to_jsonb(not coalesce((admin->>'featured')::boolean, false))) where id = $1`, [id]);
  await audit(user.id, "product.featured", "product", id);
  done();
  flash(back, "Featured flag changed.");
}

export async function duplicateProduct(fd: FormData) {
  const user = await requireStaff("products");
  const id = str(fd, "id", 80);
  const db = await getDb();
  const p = (await db.query<{ data: Product; admin: AdminProduct }>("select data, admin from products where id = $1", [id])).rows[0];
  if (!p) flash(LIST, "Product not found.", "error");
  const n = Date.now().toString(36).slice(-4);
  const nid = `${id}-copy-${n}`.slice(0, 80), sku = `${p.data.sku}-COPY-${n}`.toUpperCase().slice(0, 60), slug = `${p.data.slug}-copy-${n}`.slice(0, 110);
  const data = { ...p.data, id: nid, sku, slug, name: `${p.data.name} (copy)`, createdAt: new Date().toISOString() };
  await db.query("insert into products(id, sku, slug, category_id, status, data, admin) values($1,$2,$3,$4,'draft',$5::jsonb,$6::jsonb)", [nid, sku, slug, data.categoryId, JSON.stringify(data), JSON.stringify(p.admin)]);
  await db.query("insert into inventory(sku, on_hand) values($1,0)", [sku]);
  await audit(user.id, "product.duplicate", "product", nid, { from: id });
  done();
  flash(`${LIST}/${nid}`, "Duplicated as a draft. Its SKU was changed; set a final SKU and stock before publishing.", "info");
}

export async function bulkProducts(fd: FormData) {
  const user = await requireStaff("products");
  const ids = idsFrom(fd), op = str(fd, "op", 30), back = str(fd, "back", 300) || LIST;
  if (!ids.length || !op) flash(back, "Select products and an action.", "warn");
  const db = await getDb();
  const arg = str(fd, "arg", 60);
  let msg = "";
  if (op === "trash") { await db.query("update products set status='trash', trashed_at=now() where id = any($1::text[])", [ids]); msg = "moved to Trash"; }
  else if (op === "restore") { await db.query("update products set status='draft', trashed_at=null where id = any($1::text[])", [ids]); msg = "restored as drafts"; }
  else if (op === "delete") {
    const { rows } = await db.query<{ sku: string }>("select sku from products where id = any($1::text[]) and status = 'trash'", [ids]);
    const used = (await db.query<{ n: number }>("select count(*)::int as n from orders where lines::text ~ any($1::text[])", [rows.map((r) => r.sku)])).rows[0].n;
    if (used) flash(back, "Some of these products appear in past orders, so they cannot be deleted permanently. Keep them in Trash.", "warn");
    await db.query("delete from inventory where sku = any($1::text[])", [rows.map((r) => r.sku)]);
    await db.query("delete from products where id = any($1::text[]) and status='trash'", [ids]); msg = "deleted permanently";
  }
  else if (["draft", "pending", "private", "published"].includes(op)) { await db.query("update products set status=$2, updated_at=now() where id = any($1::text[]) and status <> 'trash'", [ids, op]); msg = `set to ${op}`; }
  else if (op === "feature" || op === "unfeature") { const on = op === "feature"; await db.query(`update products set admin = jsonb_set(admin,'{featured}',$2::jsonb), data = jsonb_set(data,'{bestSeller}',$2::jsonb) where id = any($1::text[])`, [ids, JSON.stringify(on)]); msg = on ? "featured" : "unfeatured"; }
  else if (op === "price_pct" || op === "sale_pct") {
    const pct = Number(arg);
    if (!Number.isFinite(pct) || pct < -90 || pct > 500) flash(back, "Enter a percentage between -90 and 500.", "error");
    const rows = (await db.query<{ id: string; data: Product; admin: AdminProduct }>("select id, data, admin from products where id = any($1::text[])", [ids])).rows;
    for (const r of rows) {
      const admin = { ...r.admin };
      if (op === "price_pct") {
        const base = (admin.basePrices ?? r.data.tiers.map((t) => t.unitPrice)).map((p) => Math.round(p * (1 + pct / 100) * 1e6) / 1e6);
        admin.basePrices = base;
        const data = withSale({ ...r.data, tiers: r.data.tiers.map((t, i) => ({ ...t, unitPrice: base[i] })) }, admin);
        await db.query("update products set data=$2::jsonb, admin=$3::jsonb, updated_at=now() where id=$1", [r.id, JSON.stringify(data), JSON.stringify(admin)]);
      } else {
        admin.basePrices ??= r.data.tiers.map((t) => t.unitPrice);
        admin.sale = pct > 0 ? { pct, from: "", to: "" } : undefined;
        const data = withSale(r.data, admin);
        await db.query("update products set data=$2::jsonb, admin=$3::jsonb, updated_at=now() where id=$1", [r.id, JSON.stringify(data), JSON.stringify(admin)]);
      }
    }
    msg = op === "price_pct" ? `prices changed by ${pct}%` : pct > 0 ? `put on ${pct}% sale` : "sale removed";
  }
  else if (op === "category") {
    const cat = categoryById(arg);
    if (!cat || cat.isGroup) flash(back, "Choose a category.", "error");
    await db.query(`update products set category_id = $2, data = data || jsonb_build_object('categoryId', $2::text, 'format', $3::text) where id = any($1::text[])`, [ids, cat.id, cat.format]);
    msg = "moved to " + cat.name;
  }
  else if (op === "stock") {
    const n = Math.max(0, Math.trunc(Number(arg)));
    const rows = (await db.query<{ sku: string }>("select sku from products where id = any($1::text[])", [ids])).rows;
    for (const r of rows) await setStock(null, r.sku, n, user.id, "Bulk edit");
    msg = `stock set to ${n}`;
  }
  else flash(back, "Unknown action.", "error");
  await audit(user.id, `product.bulk.${op}`, "product", null, { ids, arg });
  done();
  flash(back, `${ids.length} product(s) ${msg}.`);
}

export async function runScheduleNow() {
  await requireStaff("products");
  const { runProductSchedule } = await import("@/lib/server/products");
  const r = await runProductSchedule();
  redirect(`${LIST}?notice=${encodeURIComponent(`Schedule run: ${r.published} published, ${r.sales} sale changes.`)}&nt=ok`);
}

