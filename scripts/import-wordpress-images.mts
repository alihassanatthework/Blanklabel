// Copies each product's photos from the old WordPress shop (blanklabels.com) onto the store product with the same SKU:
// the WordPress featured image becomes the thumbnail and its gallery follows in the same order. Only images that are on a
// WordPress product page are used (nothing else from its media library); a picture listed twice on one product is used once.
//
//   npx tsx --conditions=react-server --env-file=.env.local scripts/import-wordpress-images.mts "<download folder>" [--dry-run]
//
// The download folder holds products.json ([{ sku, name, imgs: [full image URLs, featured first] }], from the WooCommerce
// Store API) and the image files under their WordPress upload paths (YYYY/MM/filename). Originals are stored byte-for-byte;
// identical files are stored once (by SHA-1). Safe to re-run.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getDb } from "../lib/server/db";
import { saveBuffer } from "../lib/server/media";

const root = process.argv[2];
const dry = process.argv.includes("--dry-run");
if (!root || !existsSync(join(root, "products.json"))) throw new Error("Pass the download folder (with products.json) as the first argument.");

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
const VARIANT = "WordPress";
const wp: { sku: string; name: string; imgs: string[] }[] = JSON.parse(readFileSync(join(root, "products.json"), "utf8"));
const uploadPath = (url: string) => decodeURIComponent(new URL(url).pathname).split("/wp-content/uploads/")[1];

const db = await getDb();
const products = new Map((await db.query<{ id: string; sku: string; name: string }>("select id, sku, data->>'name' as name from products")).rows.map((r) => [r.sku, r]));

// Check everything first, so nothing is half-done.
const plan: { prod: { id: string; sku: string; name: string }; paths: string[] }[] = [];
const skipped: string[] = [];
for (const p of wp) {
  const prod = products.get(p.sku);
  if (!prod) { skipped.push(p.sku); continue; }
  const paths = [...new Set(p.imgs.map(uploadPath))];
  for (const rel of paths) {
    if (!existsSync(join(root, rel))) throw new Error(`${p.sku}: missing file ${rel}`);
    if (!MIME[rel.split(".").pop()!.toLowerCase()]) throw new Error(`${p.sku}: not an image ${rel}`);
  }
  if (!paths.length) throw new Error(`${p.sku}: no images on WordPress`);
  plan.push({ prod, paths });
}
const missingOnWp = [...products.keys()].filter((s) => !wp.some((p) => p.sku === s));
console.log(`${plan.length} store products, ${new Set(plan.flatMap((x) => x.paths)).size} images${dry ? " (dry run)" : ""}`);
if (skipped.length) console.log(`on WordPress only (no store product): ${skipped.join(", ")}`);
if (missingOnWp.length) console.log(`store products not on WordPress (left as they are): ${missingOnWp.join(", ")}`);
if (dry) process.exit(0);

const ids = new Map<string, number>();
let stored = 0, reused = 0;
for (const { prod, paths } of plan) {
  const order: number[] = [];
  for (const [i, rel] of paths.entries()) {
    let id = ids.get(rel);
    if (!id) {
      const data = readFileSync(join(root, rel));
      const sha1 = createHash("sha1").update(data).digest("hex");
      id = (await db.query<{ id: number }>("select id from media where sha1 = $1 and status = 'active' order by id limit 1", [sha1])).rows[0]?.id;
      if (id) reused++;
      else {
        const file = rel.split("/").pop()!;
        id = await saveBuffer(data, MIME[file.split(".").pop()!.toLowerCase()], file, null, file.replace(/\.[^.]+$/, ""), { folder: `WordPress/${rel.split("/").slice(0, -1).join("/")}`, alt: prod.name });
        stored++;
      }
      id = Number(id);
      ids.set(rel, id);
    }
    order.push(id);
    await db.query(
      `insert into product_images(sku, variant, role, position, media_id, source_path) values($1,$2,$3,$4,$5,$6)
       on conflict (sku, variant, source_path) do update set role = excluded.role, position = excluded.position, media_id = excluded.media_id`,
      [prod.sku, VARIANT, i === 0 ? "primary" : "additional", i, id, `wordpress/${rel}`],
    );
  }
  await db.query("delete from product_images where sku = $1 and variant = $2 and not (source_path = any($3))", [prod.sku, VARIANT, paths.map((r) => `wordpress/${r}`)]);
  const unique = [...new Set(order)];
  await db.query(
    `update products set data = data || jsonb_build_object('images', $2::jsonb),
            admin = admin || jsonb_build_object('image', $3::int, 'gallery', $4::jsonb), updated_at = now() where id = $1`,
    [prod.id, JSON.stringify(unique.map((id) => `/media/${id}`)), unique[0], JSON.stringify(unique.slice(1))],
  );
  process.stdout.write(`\r${stored} stored, ${reused} already in library, ${plan.indexOf(plan.find((x) => x.prod === prod)!) + 1}/${plan.length} products`);
}
console.log(`\ndone: ${plan.length} products updated`);
process.exit(0);
