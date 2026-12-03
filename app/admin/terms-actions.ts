"use server";

import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, idsFrom, slugify, str } from "@/lib/server/kit";

const TAX: Record<string, string> = { product_tag: "products", attribute: "products", attr_term: "products", post_category: "posts", post_tag: "posts", product_cat: "products" };
const guard = (tax: string) => requireStaff(TAX[tax] ?? "dashboard");

async function freeSlug(tax: string, base: string, ignore?: number) {
  const db = await getDb();
  let slug = slugify(base);
  for (let i = 2; i < 100; i++) {
    const { rows } = await db.query("select 1 from terms where taxonomy = $1 and slug = $2 and ($3::bigint is null or id <> $3)", [tax, slug, ignore ?? null]);
    if (!rows[0]) return slug;
    slug = `${slugify(base)}-${i}`;
  }
  return `${slugify(base)}-${Date.now()}`;
}

export async function saveTerm(fd: FormData) {
  const user = await guard(str(fd, "tax", 30));
  const tax = str(fd, "tax", 30), back = str(fd, "back", 300) || "/admin";
  const id = Number(fd.get("id")) || null;
  const name = str(fd, "name", 120);
  if (!name) flash(back, "Enter a name.", "error");
  const slug = await freeSlug(tax, str(fd, "slug", 120) || name, id ?? undefined);
  const parent = Number(fd.get("parent_id")) || null;
  const db = await getDb();
  if (id) {
    await db.query("update terms set name=$2, slug=$3, description=$4, parent_id=$5, image_id=coalesce($6, image_id) where id=$1 and taxonomy=$7", [id, name, slug, str(fd, "description", 1000), parent === id ? null : parent, Number(fd.get("image_id")) || null, tax]);
    await audit(user.id, "term.update", tax, String(id));
    flash(back, "Updated.");
  }
  const meta = tax === "attribute" ? { type: str(fd, "type", 10) || "select" } : {};
  const sort = tax === "attr_term" ? ((await db.query<{ n: number }>("select coalesce(max(sort),0)::int + 1 as n from terms where taxonomy=$1 and parent_id=$2", [tax, parent])).rows[0].n) : 0;
  const r = await db.query<{ id: number }>("insert into terms(taxonomy, name, slug, description, parent_id, image_id, sort, meta) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb) returning id", [tax, name, slug, str(fd, "description", 1000), parent, Number(fd.get("image_id")) || null, sort, JSON.stringify(meta)]);
  await audit(user.id, "term.create", tax, String(r.rows[0].id));
  flash(back, "Added.");
}

export async function bulkTerms(fd: FormData) {
  const user = await guard(str(fd, "tax", 30));
  const tax = str(fd, "tax", 30), back = str(fd, "back", 300) || "/admin";
  const ids = idsFrom(fd).map(Number).filter(Boolean);
  if (!ids.length || str(fd, "op", 10) !== "delete") flash(back, "Select items and an action.", "warn");
  const db = await getDb();
  await db.query("update terms set parent_id = null where parent_id = any($1::bigint[])", [ids]);
  if (tax === "attribute") await db.query("delete from terms where taxonomy = 'attr_term' and parent_id = any($1::bigint[])", [ids]);
  await db.query("delete from terms where id = any($1::bigint[]) and taxonomy = $2", [ids, tax]);
  await audit(user.id, "term.delete", tax, null, { ids });
  flash(back, `${ids.length} deleted.`);
}

export async function moveTerm(fd: FormData) {
  await guard("attr_term");
  const id = Number(fd.get("id")), dir = str(fd, "dir", 4) === "up" ? -1 : 1, back = str(fd, "back", 300);
  const db = await getDb();
  const { rows } = await db.query<{ parent_id: number }>("select parent_id from terms where id = $1", [id]);
  if (!rows[0]) return;
  const sibs = (await db.query<{ id: number }>("select id from terms where taxonomy='attr_term' and parent_id=$1 order by sort, id", [rows[0].parent_id])).rows.map((r) => r.id);
  const i = sibs.indexOf(id), j = i + dir;
  if (j >= 0 && j < sibs.length) [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
  for (const [k, sid] of sibs.entries()) await db.query("update terms set sort = $2 where id = $1", [sid, k]);
  flash(back, "Order updated.");
}
