import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { can, getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit, fail, sameOrigin } from "@/lib/server/http";
import { buf, saveBuffer } from "@/lib/server/media";

export const runtime = "nodejs";

const schema = z.object({
  id: z.number().int(),
  rotate: z.number().int().min(-360).max(360).optional(),
  flipH: z.boolean().optional(),
  flipV: z.boolean().optional(),
  scale: z.number().min(5).max(400).optional(), // percent
  crop: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0.01).max(1), h: z.number().min(0.01).max(1) }).optional(),
});

/** Image editor: crop / rotate / flip / scale. Saves a NEW media item and keeps the original untouched. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !(await can(user, "media"))) return fail(401, "Not allowed");
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "Invalid edit");
  const e = parsed.data;
  const db = await getDb();
  const { rows } = await db.query<{ mime: string; filename: string; title: string; data: Uint8Array }>("select mime, filename, title, data from media where id = $1 and status = 'active'", [e.id]);
  const m = rows[0];
  if (!m || !m.mime.startsWith("image/") || m.mime === "image/svg+xml") return fail(400, "Only raster images can be edited");
  let img = sharp(buf(m.data)!, { failOn: "none" }).rotate();
  if (e.crop) {
    const meta = await img.metadata();
    const W = meta.width ?? 0, H = meta.height ?? 0;
    const left = Math.round(e.crop.x * W), top = Math.round(e.crop.y * H);
    img = sharp(await img.toBuffer()).extract({ left, top, width: Math.max(1, Math.min(W - left, Math.round(e.crop.w * W))), height: Math.max(1, Math.min(H - top, Math.round(e.crop.h * H))) });
  }
  if (e.rotate) img = sharp(await img.toBuffer()).rotate(e.rotate);
  if (e.flipH) img = sharp(await img.toBuffer()).flop();
  if (e.flipV) img = sharp(await img.toBuffer()).flip();
  if (e.scale) {
    const meta = await sharp(await img.toBuffer()).metadata();
    img = sharp(await img.toBuffer()).resize(Math.max(1, Math.round(((meta.width ?? 1) * e.scale) / 100)));
  }
  const fmt = m.mime === "image/png" ? "png" : m.mime === "image/webp" ? "webp" : "jpeg";
  const out = await (fmt === "png" ? img.png() : fmt === "webp" ? img.webp({ quality: 90 }) : img.jpeg({ quality: 90 })).toBuffer();
  const mime = fmt === "png" ? "image/png" : fmt === "webp" ? "image/webp" : "image/jpeg";
  const id = await saveBuffer(out, mime, m.filename.replace(/(\.[^.]+)?$/, `-edited$1`), user.id, `${m.title} (edited)`);
  await audit(user.id, "media.edit", "media", String(id), { from: e.id }, e);
  return NextResponse.json({ id });
}
