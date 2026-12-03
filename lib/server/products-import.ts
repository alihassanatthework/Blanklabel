import "server-only";
import { categoryById } from "@/lib/data/categories";
import type { Product } from "@/types";
import { getDb } from "./db";
import { setStock, syncTerms, withSale, type AdminProduct } from "./products";

export const IMPORT_FIELDS: { key: string; label: string; hints: string[] }[] = [
  { key: "sku", label: "SKU (required)", hints: ["sku"] },
  { key: "name", label: "Name", hints: ["name", "title", "product name"] },
  { key: "slug", label: "Slug", hints: ["slug"] },
  { key: "status", label: "Status", hints: ["status"] },
  { key: "category_id", label: "Category id", hints: ["category_id", "category"] },
  { key: "price", label: "Price of first option ($)", hints: ["price", "regular price", "regular_price"] },
  { key: "options", label: "Options (label|qty|price;…)", hints: ["options", "variations", "tiers"] },
  { key: "stock", label: "Stock", hints: ["stock", "quantity", "inventory"] },
  { key: "featured", label: "Featured (1/0)", hints: ["featured"] },
  { key: "tags", label: "Tags (comma separated)", hints: ["tags"] },
  { key: "sale_pct", label: "Sale %", hints: ["sale_pct", "sale"] },
  { key: "description", label: "Short description", hints: ["description", "short description"] },
];
export const guessMap = (headers: string[]) => Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, headers.findIndex((h) => f.hints.includes(h.trim().toLowerCase()))]));

export async function importRow(r: Record<string, string>, update: boolean, userId: string): Promise<"created" | "updated" | "skipped"> {
  const db = await getDb();
  const sku = (r.sku ?? "").trim();
  if (!sku) throw new Error("Missing SKU");
  const ex = (await db.query<{ id: string; data: Product; admin: AdminProduct; status: string }>("select id, data, admin, status from products where sku = $1", [sku])).rows[0];
  if (ex && !update) return "skipped";
  const status = (r.status ?? "").trim().toLowerCase();
  if (status && !["draft", "pending", "private", "published", "scheduled", "archived"].includes(status)) throw new Error(`Bad status "${status}"`);
  let tiers: Product["tiers"] | undefined;
  if (r.options?.trim()) {
    tiers = r.options.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
      const [label, qty, price] = p.split("|").map((x) => x.trim());
      const q = Math.trunc(Number(qty)), pr = Number(price);
      if (!(q >= 1) || !(pr > 0)) throw new Error(`Bad option "${p}"`);
      return { label: label || String(q), minQty: q, unitPrice: pr / q };
    }).sort((a, b) => a.minQty - b.minQty);
  } else if (r.price?.trim()) {
    const price = Number(r.price);
    if (!(price > 0)) throw new Error(`Bad price "${r.price}"`);
    const t = ex?.data.tiers[0];
    tiers = ex ? ex.data.tiers.map((x, i) => (i === 0 ? { ...x, unitPrice: price / t!.minQty } : x)) : [{ label: "1", minQty: 1, unitPrice: price }];
  }
  if (!ex) {
    const cat = categoryById((r.category_id ?? "").trim());
    if (!cat || cat.isGroup) throw new Error(`Unknown category "${r.category_id ?? ""}"`);
    if (!r.name?.trim()) throw new Error("Missing name");
    if (!tiers) throw new Error("Missing price or options");
    const slug = (r.slug?.trim() || r.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
    const id = `p-${slug}`.slice(0, 70);
    const data = { id, sku, slug, name: r.name.trim(), shortName: r.name.trim(), categoryId: cat.id, format: cat.format, material: cat.material ?? "direct-thermal", widthIn: 4, lengthIn: 6, coreIn: null, labelsPerUnit: 1, unitName: "case", optionName: "Quantity", printers: [], tiers, uses: [], description: r.description ?? "", features: [], specs: {}, badges: [], bestSeller: r.featured === "1", rating: 0, reviewCount: 0, isDemoPrice: false, assumed: false, relatedIds: [], sortRank: 9999, createdAt: new Date().toISOString() } as unknown as Product;
    const admin: AdminProduct = { basePrices: tiers.map((t) => t.unitPrice), featured: r.featured === "1" };
    await db.query("insert into products(id, sku, slug, category_id, status, data, admin) values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)", [id, sku, slug, cat.id, status || "draft", JSON.stringify(data), JSON.stringify(admin)]);
    await db.query("insert into inventory(sku, on_hand) values($1,0) on conflict do nothing", [sku]);
    if (r.stock?.trim()) await setStock(null, sku, Math.max(0, Math.trunc(Number(r.stock)) || 0), userId, "CSV import");
    if (r.tags?.trim()) await syncTerms("product", id, "product_tag", r.tags.split(","));
    return "created";
  }
  const admin: AdminProduct = { ...ex.admin };
  let data: Product = { ...ex.data };
  if (r.name?.trim()) data.name = r.name.trim();
  if (r.description !== undefined && r.description !== "") data.description = r.description;
  if (r.slug?.trim()) data.slug = r.slug.trim();
  if (r.featured?.trim()) { admin.featured = r.featured === "1"; data.bestSeller = admin.featured; }
  if (r.category_id?.trim()) { const cat = categoryById(r.category_id.trim()); if (!cat || cat.isGroup) throw new Error(`Unknown category "${r.category_id}"`); data = { ...data, categoryId: cat.id, format: cat.format }; }
  if (tiers) { data.tiers = tiers; admin.basePrices = tiers.map((t) => t.unitPrice); }
  if (r.sale_pct?.trim()) admin.sale = Number(r.sale_pct) > 0 ? { pct: Number(r.sale_pct), from: "", to: "" } : undefined;
  data = withSale(data, admin);
  await db.query("update products set slug=$2, category_id=$3, status=$4, data=$5::jsonb, admin=$6::jsonb, updated_at=now() where id=$1", [ex.id, data.slug, data.categoryId, status || ex.status, JSON.stringify(data), JSON.stringify(admin)]);
  if (r.stock?.trim()) await setStock(null, sku, Math.max(0, Math.trunc(Number(r.stock)) || 0), userId, "CSV import");
  if (r.tags?.trim()) await syncTerms("product", ex.id, "product_tag", r.tags.split(","));
  return "updated";
}
