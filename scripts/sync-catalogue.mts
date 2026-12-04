// Syncs data/products.json into the database (products + inventory rows). Safe to re-run.
//   npx tsx --conditions=react-server --env-file=.env.local scripts/sync-catalogue.mts [--dry-run] [--stock=<units per product>]
// - Products in the file are inserted or updated by SKU (existing stock levels and product photos are kept).
// - Products in the database but NOT in the file are removed (their open reservations are released first).
// - Run scripts/normalize-catalogue.mjs first (the importer writes 25-sheet packs; the store counts sheets).
// - New products get stock from --stock, else SEED_STOCK, else a dev default (4,000 smallest options, cases 250). In production use
//   --stock=0 (or leave stock at 0) and enter real quantities in Admin > Inventory.
import { readFileSync } from "node:fs";
import { getDb } from "../lib/server/db";
import type { Product } from "../types";

const dry = process.argv.includes("--dry-run");
const stockArg = process.argv.find((a) => a.startsWith("--stock="))?.split("=")[1];
const products = JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8")) as Product[];
const prod = process.env.NODE_ENV === "production";
/** Stock for a new product, in base units (sheets, cases). --stock / SEED_STOCK count the smallest option (e.g. 25-sheet lots). */
const defaultStock = (p: Product) => {
  const v = stockArg ?? process.env.SEED_STOCK?.trim();
  const lots = v !== undefined && v !== "" ? Number(v) : prod ? 0 : p.unitName === "sheet" ? 4000 : 250;
  return lots * p.tiers[0].minQty;
};

const db = await getDb();
const existing = (await db.query<{ sku: string }>("select sku from products")).rows.map((r) => r.sku);
const wanted = new Set(products.map((p) => p.sku));
const remove = existing.filter((s) => !wanted.has(s));
const add = products.filter((p) => !existing.includes(p.sku));
console.log(`file: ${products.length} products | db: ${existing.length} | to add: ${add.length} | to update: ${products.length - add.length} | to remove: ${remove.length}`);
if (dry) process.exit(0);

await db.tx(async (t) => {
  if (remove.length) {
    await t.query("update stock_reservations set status='released' where status='active' and sku = any($1)", [remove]);
    await t.query("delete from inventory where sku = any($1)", [remove]);
    await t.query("delete from products where sku = any($1)", [remove]);
  }
  for (const p of products) {
    await t.query(
      `insert into products(id, sku, slug, category_id, status, data) values($1,$2,$3,$4,'published',$5::jsonb)
       on conflict (sku) do update set id = excluded.id, slug = excluded.slug, category_id = excluded.category_id, data = excluded.data || case when products.data ? 'images' then jsonb_build_object('images', products.data->'images') else '{}'::jsonb end, updated_at = now()`,
      [p.id, p.sku, p.slug, p.categoryId, JSON.stringify(p)],
    );
  }
  for (const p of add) {
    const stock = defaultStock(p);
    await t.query("insert into inventory(sku, on_hand) values($1,$2) on conflict (sku) do nothing", [p.sku, stock]);
    if (stock > 0) await t.query("insert into inventory_movements(sku, qty, type, note) values($1,$2,'receipt','Catalogue import stock')", [p.sku, stock]);
  }
});
const n = (await db.query<{ n: number }>("select count(*)::int as n from products")).rows[0].n;
console.log(`done. products in database: ${n}`);
process.exit(0);
