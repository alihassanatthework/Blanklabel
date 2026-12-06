import "server-only";
import { randomBytes } from "node:crypto";
import productsJson from "@/data/products.json";
import productSeoJson from "@/data/seo/product-seo.json";
import siteJson from "@/data/site.json";
import type { Product } from "@/types";
import type { Db } from "./db";
import { hashPassword } from "./password";

const LEGACY_REDIRECTS: [string, string][] = [
  // WooCommerce URL patterns. The exact list of the 12 live 404s must come from Search Console / Rank Math.
  ["/product-category", "/shop"],
  ["/my-account", "/account"],
  ["/order-tracking", "/account"],
  ["/blog", "/news"],
  ["/returns-policy", "/returns"],
  ["/shipping-policy", "/shipping"],
  ["/privacy", "/privacy-policy"],
  ["/terms", "/terms-and-conditions"],
  // Live-store links (footer and My account menu) that are not real routes here.
  ["/refund_returns", "/returns"],
  ["/wp-login.php", "/login"],
  ["/my-account/wishlist", "/wishlist"],
  ["/my-account/compare", "/compare"],
];

/** Seeds an empty database. Never touches existing data. */
export async function seedIfEmpty(db: Db) {
  const { rows } = await db.query<{ n: number }>("select count(*)::int as n from products");
  if (rows[0].n > 0) return;
  const prod = process.env.NODE_ENV === "production";
  // In production the real stock must be imported; never invent stock there.
  const override = process.env.SEED_STOCK?.trim();
  await db.tx(async (t) => {
    for (const p of productsJson as unknown as Product[]) {
      // Counted in the product's smallest option (25-sheet lots, single cases); dev defaults cover the pallet options.
      const stock = override ? Number(override) : prod ? 0 : p.unitName === "sheet" ? 4000 : 250;
      const seo = (productSeoJson as Record<string, object>)[p.sku];
      await t.query(`insert into products(id, sku, slug, category_id, status, data, admin) values($1,$2,$3,$4,'published',$5::jsonb,$6::jsonb)`, [
        p.id,
        p.sku,
        p.slug,
        p.categoryId,
        JSON.stringify(p),
        JSON.stringify(seo ? { seo } : {}),
      ]);
      // Stock is held in base units (sheets, cases ...); SEED_STOCK counts the product's smallest option.
      const units = stock * p.tiers[0].minQty;
      await t.query(`insert into inventory(sku, on_hand) values($1,$2)`, [p.sku, units]);
      if (units > 0)
        await t.query(`insert into inventory_movements(sku, qty, type, note) values($1,$2,'receipt','Initial seed stock')`, [p.sku, units]);
    }
    for (const [code, rate] of Object.entries(siteJson.promoCodes as Record<string, number>)) {
      await t.query(`insert into promo_codes(code, type, value) values($1,'percent',$2) on conflict do nothing`, [code, Math.round(rate * 100)]);
    }
    for (const [from, to] of LEGACY_REDIRECTS) {
      await t.query(`insert into redirects(from_path, to_path, code) values($1,$2,301) on conflict do nothing`, [from, to]);
    }
  });

  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  if (email) {
    const generated = !process.env.ADMIN_PASSWORD;
    const password = process.env.ADMIN_PASSWORD ?? randomBytes(9).toString("base64url");
    await db.query(`insert into users(email, password_hash, name, role, email_verified) values($1,$2,'Admin','admin',true) on conflict do nothing`, [
      email,
      await hashPassword(password),
    ]);
    if (generated) console.log(`[seed] Admin ${email} created with generated password: ${password}`);
  } else if (!prod) {
    const dev = randomBytes(9).toString("base64url");
    await db.query(`insert into users(email, password_hash, name, role, email_verified) values('admin@blanklabels.test',$1,'Dev Admin','admin',true)`, [
      await hashPassword(dev),
    ]);
    console.log(`[seed] Dev admin: admin@blanklabels.test / ${dev}  (in-memory dev data only)`);
  }
}
