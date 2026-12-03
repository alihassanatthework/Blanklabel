import "server-only";
import { getDb } from "./db";

export interface TrashSource {
  key: string;
  label: string;
  cap: string;
  table: string;
  /** SQL expressions: id, title, trashed-at */
  id: string;
  title: string;
  where: string;
  restore: string;
  at: string;
  href?: (id: string) => string;
}
export const TRASH_SOURCES: TrashSource[] = [
  { key: "post", label: "Post", cap: "posts", table: "posts", id: "id::text", title: "title", where: "status = 'trash' and type = 'post'", restore: "status = 'draft', trashed_at = null", at: "coalesce(trashed_at, updated_at)", href: (i) => `/admin/posts/${i}` },
  { key: "page", label: "Page", cap: "pages", table: "posts", id: "id::text", title: "title", where: "status = 'trash' and type = 'page'", restore: "status = 'draft', trashed_at = null", at: "coalesce(trashed_at, updated_at)", href: (i) => `/admin/pages/${i}` },
  { key: "media", label: "Media", cap: "media", table: "media", id: "id::text", title: "coalesce(nullif(title,''), filename)", where: "status = 'trash'", restore: "status = 'active', trashed_at = null", at: "coalesce(trashed_at, created_at)", href: (i) => `/admin/media/${i}` },
  { key: "product", label: "Product", cap: "products", table: "products", id: "id", title: "data->>'name'", where: "status = 'trash'", restore: "status = 'draft', trashed_at = null", at: "coalesce(trashed_at, updated_at)", href: (i) => `/admin/products/${i}` },
  { key: "review", label: "Review", cap: "reviews", table: "reviews", id: "id::text", title: "left(author || ': ' || body, 80)", where: "status = 'trash'", restore: "status = 'pending', trashed_at = null", at: "coalesce(trashed_at, created_at)" },
  { key: "comment", label: "Comment", cap: "comments", table: "comments", id: "id::text", title: "left(author || ': ' || content, 80)", where: "status = 'trash'", restore: "status = 'pending'", at: "created_at" },
  { key: "order", label: "Order", cap: "orders", table: "orders", id: "id::text", title: "number || ' - ' || email", where: "trashed_at is not null", restore: "trashed_at = null", at: "trashed_at", href: (i) => `/admin/orders/${i}` },
  { key: "coupon", label: "Coupon", cap: "promos", table: "promo_codes", id: "code", title: "code", where: "trashed_at is not null", restore: "trashed_at = null", at: "trashed_at" },
  { key: "submission", label: "Form entry", cap: "forms", table: "form_submissions", id: "id::text", title: "left(data::text, 80)", where: "status = 'trash'", restore: "status = 'new'", at: "created_at" },
];
export const sourceOf = (key: string) => TRASH_SOURCES.find((s) => s.key === key);

/** Permanently remove items trashed more than `days` ago. Run by the daily cron job. */
export async function purgeTrash(days = 30): Promise<number> {
  const db = await getDb();
  let n = 0;
  for (const s of TRASH_SOURCES) {
    if (s.key === "order") continue; // orders are financial records: never auto-deleted
    const r = await db.query(`delete from ${s.table} where ${s.where} and ${s.at} < now() - ($1 || ' days')::interval`, [String(days)]);
    n += r.rowCount;
  }
  return n;
}
