// Imports the "Organized by SKU" photo folders into the media library and the product_images inventory, and sets the
// photos on the matching store products. Safe to re-run: identical files are stored once (by SHA-1) and rows are upserted.
//
//   npx tsx --conditions=react-server --env-file=.env.local scripts/import-product-images.mts "<path to _Organized by SKU>" [--dry-run] [--only=BL-INT-PP]
//
// Folder layout read (anything else, incl. "Needs Review" and "_Template...", is skipped):
//   <SKU>/Primary Thumbnail/<file>                      e.g. BL-SL-10/Primary Thumbnail/BL-SL-10.PNG
//   <SKU>/Additional Images/<file>
//   <family>/<Colour> - <exact SKU>/Primary Thumbnail/   e.g. BL-CDTR-1-40060/Blue - BL-CDTR-1-40060-BLUE/...  (colour variant)
//   <SKU>/<pack>/Primary Thumbnail/                      e.g. BL-INT-PP/100 Sheets/...                           (pack variant)
// Originals are stored byte-for-byte (full quality); the media library adds WebP thumbnail/medium/large sizes.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { getDb } from "../lib/server/db";
import { saveBuffer } from "../lib/server/media";
import type { Product } from "../types";

const root = process.argv[2];
const dry = process.argv.includes("--dry-run");
const only = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1];
if (!root || !statSync(root).isDirectory()) throw new Error("Pass the path of the organized folder as the first argument.");

/** Which variant's photos the store product shows, where a SKU has several (colours are separate SKUs already). */
const STORE_VARIANT: Record<string, string> = {
  "BL-DTR-1-40060": "White",
  "BL-DTR-3-40060": "White",
  "BL-INT-CNS": "100 Sheets",
  "BL-INT-PP": "100 Sheets",
  "BL-INT-FE": "250 Sheets", // the 100/1000 sets carry "100 Sheets"/"1000 Sheets" badges; 250 has none, so it fits every option
};
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
const num = (f: string) => Number(/\((\d+)\)\.[^.]+$/.exec(f)?.[1] ?? 1);

interface Item { sku: string; variant: string; role: "primary" | "additional"; file: string; rel: string; folder: string }
const items: Item[] = [];
const isDir = (p: string) => statSync(p).isDirectory();
const images = (d: string) => (isDir(d) ? readdirSync(d).filter((f) => MIME[f.split(".").pop()!.toLowerCase()]).sort((a, b) => num(a) - num(b)) : []);
function collect(dir: string, sku: string, variant: string) {
  for (const [sub, role] of [["Primary Thumbnail", "primary"], ["Additional Images", "additional"]] as const) {
    const d = join(dir, sub);
    try { statSync(d); } catch { continue; }
    for (const f of images(d)) items.push({ sku, variant, role, file: join(d, f), rel: relative(root, join(d, f)), folder: relative(root, dir) });
  }
}
for (const top of readdirSync(root).sort()) {
  const t = join(root, top);
  if (!isDir(t) || top === "Needs Review" || top.startsWith("_") || top.startsWith(".")) continue;
  if (readdirSync(t).includes("Primary Thumbnail")) collect(t, top, "");
  for (const sub of readdirSync(t).sort()) {
    const s = join(t, sub);
    if (!isDir(s) || sub === "Primary Thumbnail" || sub === "Additional Images") continue;
    const m = /^(.+?) - (BL-[A-Z0-9-]+)$/.exec(sub); // "Blue - BL-CDTR-1-40060-BLUE" -> colour variant with its own SKU
    collect(s, m ? m[2] : top, m ? m[1] : sub);
  }
}
const work = only ? items.filter((i) => i.sku === only) : items;
const primaries = new Set(work.filter((i) => i.role === "primary").map((i) => `${i.sku}|${i.variant}`));
const groups = new Set(work.map((i) => `${i.sku}|${i.variant}`));
for (const g of groups) if (!primaries.has(g)) throw new Error(`No primary thumbnail for ${g}`);
console.log(`found ${work.length} images in ${groups.size} SKU/variant folders${dry ? " (dry run)" : ""}`);
if (dry) process.exit(0);

const db = await getDb();
const products = new Map((await db.query<{ id: string; sku: string; data: Product }>("select id, sku, data from products")).rows.map((r) => [r.sku, r]));
let stored = 0, reused = 0;
const pos = new Map<string, number>();
for (const it of work) {
  const data = readFileSync(it.file);
  const sha1 = createHash("sha1").update(data).digest("hex");
  let mediaId = (await db.query<{ id: number }>("select id from media where sha1 = $1 and status = 'active' order by id limit 1", [sha1])).rows[0]?.id;
  if (mediaId) reused++;
  else {
    const name = products.get(it.sku)?.data.name ?? it.sku;
    const label = [it.sku, it.variant, it.role === "primary" ? "Primary thumbnail" : it.file.split("/").pop()!.replace(/\.[^.]+$/, "")].filter(Boolean).join(" - ");
    mediaId = await saveBuffer(data, MIME[it.file.split(".").pop()!.toLowerCase()], it.file.split("/").pop()!, null, label, { folder: it.folder, alt: it.variant ? `${name} - ${it.variant}` : name });
    stored++;
  }
  const key = `${it.sku}|${it.variant}`;
  const p = it.role === "primary" ? 0 : (pos.get(key) ?? 0) + 1;
  if (it.role !== "primary") pos.set(key, p);
  await db.query(
    `insert into product_images(sku, variant, role, position, media_id, source_path) values($1,$2,$3,$4,$5,$6)
     on conflict (sku, variant, source_path) do update set role = excluded.role, position = excluded.position, media_id = excluded.media_id`,
    [it.sku, it.variant, it.role, p, mediaId, it.rel],
  );
  process.stdout.write(`\r${stored} stored, ${reused} already in library`);
}
console.log();

// Put the photos on the store products (primary first, then the additional images in order).
const linked: string[] = [];
for (const sku of new Set(work.map((i) => i.sku))) {
  const prod = products.get(sku);
  if (!prod) continue;
  const variants = (await db.query<{ variant: string }>("select distinct variant from product_images where sku = $1", [sku])).rows.map((r) => r.variant);
  const variant = STORE_VARIANT[sku] ?? (variants.length === 1 ? variants[0] : undefined);
  if (variant === undefined || !variants.includes(variant)) { console.warn(`skip ${sku}: choose which variant the product shows (${variants.join(", ")})`); continue; }
  const ids = (await db.query<{ media_id: number }>(
    "select media_id from product_images where sku = $1 and variant = $2 order by (role = 'primary') desc, position", [sku, variant])).rows.map((r) => Number(r.media_id));
  const unique = [...new Set(ids)];
  await db.query(
    `update products set data = data || jsonb_build_object('images', $2::jsonb),
            admin = admin || jsonb_build_object('image', $3::int, 'gallery', $4::jsonb), updated_at = now() where id = $1`,
    [prod.id, JSON.stringify(unique.map((id) => `/media/${id}`)), unique[0], JSON.stringify(unique.slice(1))],
  );
  linked.push(`${sku}${variant ? ` (${variant})` : ""}: ${unique.length} photos`);
}
console.log(`linked ${linked.length} store products:\n  ${linked.join("\n  ")}`);
const notOnStore = [...new Set(work.map((i) => i.sku))].filter((s) => !products.has(s));
if (notOnStore.length) console.log(`in the media library only (no store product with this SKU yet): ${notOnStore.join(", ")}`);
process.exit(0);
