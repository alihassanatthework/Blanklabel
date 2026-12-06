import "server-only";
import { revalidateTag } from "next/cache";
import { leafCategories } from "@/lib/data/categories";
import type { Product } from "@/types";
import { getDb, type Queryable } from "./db";
import { adjustStock } from "./inventory";

export interface Attr { name: string; values: string[]; visible: boolean; variation: boolean }
export interface AdminProduct {
  type?: "simple" | "variable" | "grouped" | "external";
  virtual?: boolean; downloadable?: boolean; files?: { name: string; url: string }[]; downloadLimit?: number; downloadExpiry?: number;
  taxStatus?: "taxable" | "shipping" | "none"; taxClass?: string; soldIndividually?: boolean; backorders?: "no" | "notify" | "yes"; manageStock?: boolean;
  weight?: string; dims?: { l: string; w: string; h: string }; shippingClass?: string;
  crossSellIds?: string[]; groupedIds?: string[]; externalUrl?: string; buttonText?: string; purchaseNote?: string; reviewsEnabled?: boolean;
  visibility?: "visible" | "hidden" | "search" | "catalog"; featured?: boolean; password?: string;
  attributes?: Attr[]; image?: number | null; gallery?: number[];
  sale?: { pct: number; from: string; to: string };
  basePrices?: number[]; hiddenTiers?: Product["tiers"];
  seo?: Record<string, unknown>;
  faqs?: { q: string; a: string }[];
}

export const PRODUCT_STATUSES = ["draft", "pending", "private", "scheduled", "published"] as const;

/** Is a scheduled sale running right now? */
export function saleActive(s: AdminProduct["sale"], now = new Date()) {
  if (!s || !(s.pct > 0)) return false;
  if (s.from && new Date(s.from) > now) return false;
  if (s.to && new Date(s.to + "T23:59:59") < now) return false;
  return true;
}

/** Recompute storefront tier prices from the regular prices + sale. */
export function withSale(data: Product, admin: AdminProduct, now = new Date()): Product {
  const base = admin.basePrices;
  if (!base || base.length !== data.tiers.length) return data;
  const on = saleActive(admin.sale, now);
  const factor = on ? 1 - (admin.sale!.pct as number) / 100 : 1;
  return { ...data, onSale: on, tiers: data.tiers.map((t, i) => ({ ...t, unitPrice: Math.round(base[i] * factor * 1e6) / 1e6 })) };
}

/** Switch sales on/off and publish scheduled products. Called by the cron job and the admin Scheduled actions screen. */
export async function runProductSchedule(): Promise<{ sales: number; published: number }> {
  const db = await getDb();
  let sales = 0, published = 0;
  const { rows } = await db.query<{ id: string; data: Product; admin: AdminProduct }>("select id, data, admin from products where admin ? 'sale' and status <> 'trash'");
  for (const r of rows) {
    const next = withSale(r.data, r.admin);
    if (!!next.onSale !== !!r.data.onSale) {
      await db.query("update products set data = $2::jsonb, updated_at = now() where id = $1", [r.id, JSON.stringify(next)]);
      sales++;
    }
  }
  const pub = await db.query("update products set status = 'published', updated_at = now() where status = 'scheduled' and publish_at <= now()");
  published = pub.rowCount;
  if (sales || published) revalidateTag("catalog");
  return { sales, published };
}

export async function setStock(q: Queryable | null, sku: string, target: number, userId: string | null, note: string) {
  const db = q ?? (await getDb());
  const { rows } = await db.query<{ on_hand: number }>("select on_hand from inventory where sku = $1", [sku]);
  if (!rows[0]) {
    await db.query("insert into inventory(sku, on_hand) values($1,$2)", [sku, Math.max(0, target)]);
    return;
  }
  const delta = target - rows[0].on_hand;
  if (delta) await adjustStock(sku, delta, "adjust", userId, note);
}

export const leafOptions = () => leafCategories().map((c) => ({ id: c.id, name: c.name, format: c.format, material: c.material }));

/** Names -> term ids (creating missing terms), then link to the object. */
export async function syncTerms(objectType: string, objectId: string, tax: string, names: string[], q?: Queryable) {
  const db = q ?? (await getDb());
  await db.query("delete from object_terms where object_type = $1 and object_id = $2 and term_id in (select id from terms where taxonomy = $3)", [objectType, objectId, tax]);
  for (const raw of names) {
    const name = raw.trim().slice(0, 80);
    if (!name) continue;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "term";
    const t = await db.query<{ id: number }>(
      `insert into terms(taxonomy, name, slug) values($1,$2,$3) on conflict (taxonomy, slug) do update set name = terms.name returning id`, [tax, name, slug]);
    await db.query("insert into object_terms(object_type, object_id, term_id) values($1,$2,$3) on conflict do nothing", [objectType, objectId, t.rows[0].id]);
  }
}
export async function termNames(objectType: string, objectId: string, tax: string): Promise<string[]> {
  const db = await getDb();
  return (await db.query<{ name: string }>("select t.name from object_terms o join terms t on t.id = o.term_id where o.object_type = $1 and o.object_id = $2 and t.taxonomy = $3 order by t.name", [objectType, objectId, tax])).rows.map((r) => r.name);
}
