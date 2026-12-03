import "server-only";
import { gzipSync } from "node:zlib";
import { getDb } from "./db";

/** Tables included in a backup (secrets such as password hashes and TOTP secrets are never exported). Media binaries are excluded. */
const TABLES: Record<string, string> = {
  settings: "select * from settings", products: "select * from products", inventory: "select * from inventory", orders: "select * from orders", order_notes: "select * from order_notes", refunds: "select * from refunds",
  promo_codes: "select * from promo_codes", posts: "select * from posts", revisions: "select * from revisions", comments: "select * from comments", terms: "select * from terms", object_terms: "select * from object_terms",
  menus: "select * from menus", forms: "select * from forms", form_submissions: "select * from form_submissions", subscribers: "select * from subscribers", redirects: "select * from redirects", reviews: "select * from reviews",
  contact_messages: "select * from contact_messages", roles: "select * from roles",
  users: "select id, email, name, role, username, first_name, last_name, display_name, created_at, last_login_at from users",
  media_meta: "select id, filename, title, alt, mime, size, width, height, created_at from media",
};
export async function createBackup(kind: "manual" | "scheduled"): Promise<number> {
  const db = await getDb();
  const data: Record<string, unknown[]> = {}, counts: Record<string, number> = {};
  for (const [t, sql] of Object.entries(TABLES)) {
    try { data[t] = (await db.query(sql)).rows; counts[t] = data[t].length; } catch { counts[t] = -1; }
  }
  const buf = gzipSync(Buffer.from(JSON.stringify({ version: 1, at: new Date().toISOString(), tables: data })));
  const { rows } = await db.query<{ id: number }>("insert into backups(kind, size, tables, data) values($1,$2,$3::jsonb,$4) returning id", [kind, buf.length, JSON.stringify(counts), buf]);
  await db.query("delete from backups where id in (select id from backups order by created_at desc offset 10)");
  return rows[0].id;
}
