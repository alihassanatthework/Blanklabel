import { NextResponse } from "next/server";
import { can, getCurrentUser } from "@/lib/server/auth";
import { toCsv } from "@/lib/server/csv";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import type { AdminProduct } from "@/lib/server/products";
import type { Product } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ALL = ["id", "sku", "name", "slug", "status", "category_id", "price", "options", "stock", "featured", "tags", "sale_pct", "description"];

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !(await can(user, "products"))) return new NextResponse("Forbidden", { status: 403 });
  const u = new URL(req.url);
  const cols = u.searchParams.getAll("col").filter((c) => ALL.includes(c));
  const use = cols.length ? cols : ALL;
  const params: unknown[] = [];
  const where = ["p.status <> 'trash'"];
  if (u.searchParams.get("status")) { params.push(u.searchParams.get("status")); where.push(`p.status = $${params.length}`); }
  if (u.searchParams.get("cat")) { params.push(u.searchParams.get("cat")); where.push(`p.category_id = $${params.length}`); }
  const db = await getDb();
  const { rows } = await db.query<{ id: string; sku: string; slug: string; status: string; category_id: string; data: Product; admin: AdminProduct; on_hand: number | null; tags: string | null }>(
    `select p.id, p.sku, p.slug, p.status, p.category_id, p.data, p.admin, i.on_hand,
       (select string_agg(t.name, ', ' order by t.name) from object_terms o join terms t on t.id = o.term_id where o.object_type = 'product' and o.object_id = p.id and t.taxonomy = 'product_tag') as tags
     from products p left join inventory i on i.sku = p.sku where ${where.join(" and ")} order by p.id`, params);
  const val = (r: (typeof rows)[number], c: string): unknown => {
    const t0 = r.data.tiers[0];
    switch (c) {
      case "price": return t0 ? Math.round((r.admin.basePrices?.[0] ?? t0.unitPrice) * t0.minQty * 100) / 100 : "";
      case "options": return r.data.tiers.map((t, i) => `${t.label}|${t.minQty}|${Math.round((r.admin.basePrices?.[i] ?? t.unitPrice) * t.minQty * 100) / 100}`).join(";");
      case "stock": return r.on_hand ?? 0;
      case "featured": return (r.admin.featured ?? r.data.bestSeller) ? 1 : 0;
      case "tags": return r.tags ?? "";
      case "sale_pct": return r.admin.sale?.pct ?? "";
      case "name": return r.data.name;
      case "description": return r.data.description;
      case "category_id": return r.category_id;
      default: return (r as unknown as Record<string, unknown>)[c];
    }
  };
  await audit(user.id, "product.export", "product", null, undefined, { rows: rows.length });
  return new NextResponse(toCsv(use, rows.map((r) => use.map((c) => val(r, c)))), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="products-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
