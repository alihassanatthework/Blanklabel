import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { cfg, MEDIA_DEFAULTS } from "./config";
import { getDb } from "./db";

export const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg",
  "application/pdf": "pdf", "text/csv": "csv", "text/plain": "txt", "video/mp4": "mp4",
};
export const isImage = (mime: string) => mime.startsWith("image/");
export const mediaUrl = (id: number | string, size: "full" | "large" | "medium" | "thumb" = "full") => (size === "full" ? `/media/${id}` : `/media/${id}/${size}`);
export const buf = (b: unknown): Buffer | null => (b ? Buffer.from(b as Uint8Array) : null);

/** Store an uploaded file; generate thumbnail/medium/large for raster images. */
export async function saveUpload(file: File, userId: string | null, opts: { title?: string; parentTitle?: string } = {}) {
  const mime = file.type || "application/octet-stream";
  if (!ALLOWED_MIME[mime]) throw new Error(`File type not allowed: ${mime || "unknown"}`);
  const s = await cfg("media", MEDIA_DEFAULTS);
  if (file.size > s.maxMb * 1024 * 1024) throw new Error(`File is larger than ${s.maxMb} MB`);
  const data = Buffer.from(await file.arrayBuffer());
  return saveBuffer(data, mime, file.name, userId, opts.title);
}

/** Is this buffer a WebP file? (generated sizes are WebP; the original keeps its own format) */
export const isWebp = (b: Buffer) => b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";

/**
 * Store a file. The original bytes are kept untouched (full quality); thumbnail/medium/large are generated as WebP for fast pages.
 * opts.folder overrides the year/month folder (e.g. a SKU), opts.alt sets the alt text.
 */
export async function saveBuffer(data: Buffer, mime: string, filename: string, userId: string | null, title?: string, opts: { folder?: string; alt?: string } = {}) {
  const s = await cfg("media", MEDIA_DEFAULTS);
  let width: number | null = null, height: number | null = null;
  let thumb: Buffer | null = null, medium: Buffer | null = null, large: Buffer | null = null;
  if (isImage(mime) && mime !== "image/svg+xml") {
    const img = sharp(data, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    width = meta.width ?? null;
    height = meta.height ?? null;
    const enc = (p: ReturnType<typeof sharp>) => p.webp({ quality: 85 });
    thumb = await enc(sharp(data, { failOn: "none" }).rotate().resize(s.thumb, s.thumb, { fit: s.cropThumb ? "cover" : "inside", withoutEnlargement: true })).toBuffer();
    if ((width ?? 0) > s.medium || (height ?? 0) > s.medium) medium = await enc(sharp(data, { failOn: "none" }).rotate().resize(s.medium, s.medium, { fit: "inside", withoutEnlargement: true })).toBuffer();
    if ((width ?? 0) > s.large || (height ?? 0) > s.large) large = await enc(sharp(data, { failOn: "none" }).rotate().resize(s.large, s.large, { fit: "inside", withoutEnlargement: true })).toBuffer();
  }
  const now = new Date();
  const folder = opts.folder ?? (s.byMonth ? `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}` : "");
  const sha1 = createHash("sha1").update(data).digest("hex");
  const db = await getDb();
  const safe = filename.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
  const { rows } = await db.query<{ id: number }>(
    `insert into media(filename, mime, size, width, height, title, alt, uploaded_by, folder, data, thumb, medium, large, sha1)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
    [safe, mime, data.length, width, height, title ?? safe.replace(/\.[^.]+$/, ""), opts.alt ?? "", userId, folder, data, thumb, medium, large, sha1],
  );
  return rows[0].id;
}

/** Where is a media item used? (products, posts, users, categories, settings) */
export async function mediaUsage(id: number): Promise<{ type: string; label: string; href: string }[]> {
  const db = await getDb();
  const rx = `/media/${id}(/|"|$|\\\\)`;
  const out: { type: string; label: string; href: string }[] = [];
  const q = async (sql: string, params: unknown[] = [id, rx]) => (await db.query<Record<string, string>>(sql, params)).rows;
  for (const r of await q("select id, data->>'name' as name from products where status <> 'trash' and (admin::text ~ $2 or admin->'gallery' @> $1::text::jsonb)")) out.push({ type: "Product", label: r.name ?? r.id, href: `/admin/products/${r.id}` });
  for (const r of await q("select id, title, type from posts where status <> 'trash' and (featured_id = $1 or content::text ~ $2 or seo::text ~ $2)")) out.push({ type: r.type === "page" ? "Page" : "Post", label: r.title || "(no title)", href: `/admin/${r.type === "page" ? "pages" : "posts"}/${r.id}` });
  for (const r of await q("select id, email from users where avatar_id = $1", [id])) out.push({ type: "User avatar", label: r.email, href: `/admin/users/${r.id}` });
  for (const r of await q("select id, name from terms where image_id = $1", [id])) out.push({ type: "Term", label: r.name, href: "/admin/products/categories" });
  for (const r of await q("select key from settings where value::text ~ $1", [rx])) out.push({ type: "Setting", label: r.key, href: "/admin/appearance/customize" });
  return out;
}
