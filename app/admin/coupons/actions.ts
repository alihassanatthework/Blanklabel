"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, idsFrom, str } from "@/lib/server/kit";

const TYPES = ["percent", "fixed", "fixed_product", "free_shipping"];
const num = (fd: FormData, k: string) => Number(String(fd.get(k) ?? "").replace(/[$,%\s]/g, ""));
const list = (s: string) => s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

async function skusToIds(skus: string[]) {
  if (!skus.length) return [];
  const { rows } = await (await getDb()).query<{ id: string }>("select id from products where data->>'sku' = any($1::text[])", [skus]);
  return rows.map((r) => r.id);
}

export async function saveCoupon(fd: FormData) {
  const user = await requireStaff("promos");
  const original = str(fd, "original", 40);
  const code = str(fd, "code", 40).toUpperCase();
  const type = str(fd, "type");
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) flash(original ? `/admin/coupons/${original}` : "/admin/coupons/new", "Code must be 3-40 letters, numbers, - or _.", "error");
  if (!TYPES.includes(type)) flash("/admin/coupons/new", "Choose a discount type.", "error");
  const raw = num(fd, "value");
  if (!(raw >= 0) || (type === "percent" && raw > 100)) flash(`/admin/coupons/${original || "new"}`, "Enter a valid amount (percent must be 0-100).", "error");
  const value = type === "percent" ? Math.round(raw) : type === "free_shipping" ? 0 : Math.round(raw * 100);
  const cents = (k: string) => (fd.get(k) && String(fd.get(k)).trim() !== "" ? Math.round(num(fd, k) * 100) : null);
  const intOrNull = (k: string) => (String(fd.get(k) ?? "").trim() === "" ? null : Math.max(0, Math.trunc(num(fd, k))));
  const date = (k: string) => (str(fd, k) ? new Date(str(fd, k)) : null);
  const db = await getDb();
  const productIds = await skusToIds(list(str(fd, "skus")));
  const excludedIds = await skusToIds(list(str(fd, "xskus")));
  const params = [code, type, value, cents("min") ?? 0, cents("max"), intOrNull("limit"), date("starts"), date("ends"), bool(fd, "active"), str(fd, "description", 300), bool(fd, "individual"), bool(fd, "nosale"),
    JSON.stringify(productIds), JSON.stringify(excludedIds), JSON.stringify(fd.getAll("cats").map(String)), JSON.stringify(fd.getAll("xcats").map(String)), JSON.stringify(list(str(fd, "emails")).map((e) => e.toLowerCase())),
    intOrNull("perUser"), intOrNull("items"), bool(fd, "freeShip")];
  const cols = "type, value, min_spend_cents, max_spend_cents, usage_limit, starts_at, ends_at, active, description, individual_use, exclude_sale, product_ids, excluded_product_ids, category_ids, excluded_category_ids, allowed_emails, per_user_limit, limit_items, free_shipping";
  if (original) {
    if (original !== code) flash(`/admin/coupons/${original}`, "A coupon code can't be renamed: create a new one.", "error");
    await db.query(`update promo_codes set (${cols}) = ($2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,$18,$19,$20) where code = $1`, params);
  } else {
    const dup = await db.query("select 1 from promo_codes where code = $1", [code]);
    if (dup.rows[0]) flash("/admin/coupons/new", "That code already exists.", "error");
    await db.query(`insert into promo_codes(code, ${cols}) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,$18,$19,$20)`, params);
  }
  await audit(user.id, "coupon.save", "coupon", code);
  revalidatePath("/admin/coupons");
  flash(`/admin/coupons/${code}`, "Coupon saved.");
}

export async function bulkCoupons(fd: FormData) {
  const user = await requireStaff("promos");
  const op = str(fd, "op"), ids = idsFrom(fd), to = str(fd, "back", 300).startsWith("/admin") ? str(fd, "back", 300) : "/admin/coupons";
  if (!op || !ids.length) flash(to, "Choose an action and at least one coupon.", "warn");
  const db = await getDb();
  const sql: Record<string, string> = {
    enable: "update promo_codes set active = true where code = any($1::text[])", disable: "update promo_codes set active = false where code = any($1::text[])",
    trash: "update promo_codes set trashed_at = now() where code = any($1::text[])", restore: "update promo_codes set trashed_at = null where code = any($1::text[])",
    delete: "delete from promo_codes where code = any($1::text[]) and trashed_at is not null", reset: "update promo_codes set used = 0, used_by = '[]' where code = any($1::text[])",
  };
  if (!sql[op]) flash(to, "Unknown action.", "error");
  const r = await db.query(sql[op], [ids]);
  await audit(user.id, `coupon.bulk.${op}`, "coupon", ids.join(","));
  revalidatePath("/admin/coupons");
  flash(to, `${r.rowCount} coupon(s) updated.`);
}

/** Generate many unique single-use codes sharing the same rules as an existing template coupon. */
export async function generateCoupons(fd: FormData) {
  const user = await requireStaff("promos");
  const tpl = str(fd, "template", 40).toUpperCase(), prefix = str(fd, "prefix", 12).toUpperCase().replace(/[^A-Z0-9]/g, ""), n = Math.min(500, Math.max(1, Math.trunc(num(fd, "count"))));
  const db = await getDb();
  const t = await db.query("select 1 from promo_codes where code = $1", [tpl]);
  if (!t.rows[0]) flash("/admin/coupons", `Template coupon "${tpl}" not found.`, "error");
  let made = 0;
  for (let i = 0; i < n * 2 && made < n; i++) {
    const code = `${prefix}${randomBytes(4).toString("hex").toUpperCase()}`;
    const r = await db.query(
      `insert into promo_codes(code, type, value, min_spend_cents, max_spend_cents, usage_limit, starts_at, ends_at, active, description, individual_use, exclude_sale, product_ids, excluded_product_ids, category_ids, excluded_category_ids, allowed_emails, per_user_limit, limit_items, free_shipping)
       select $2, type, value, min_spend_cents, max_spend_cents, 1, starts_at, ends_at, active, description, individual_use, exclude_sale, product_ids, excluded_product_ids, category_ids, excluded_category_ids, allowed_emails, per_user_limit, limit_items, free_shipping from promo_codes where code = $1
       on conflict do nothing`, [tpl, code]);
    made += r.rowCount;
  }
  await audit(user.id, "coupon.generate", "coupon", tpl, undefined, { made });
  flash("/admin/coupons", `${made} single-use code(s) generated from ${tpl}.`);
}
