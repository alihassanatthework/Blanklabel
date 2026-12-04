import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { buf, isWebp } from "@/lib/server/media";

export const runtime = "nodejs";

/** Public media file: /media/12 (original), /media/12/large|medium|thumb. Trashed files are not served. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; size?: string[] }> }) {
  const { id, size } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new NextResponse("Not found", { status: 404 });
  const which = size?.[0];
  const col = which === "thumb" ? "thumb" : which === "medium" ? "medium" : which === "large" ? "large" : "data";
  const db = await getDb();
  const { rows } = await db.query<{ mime: string; filename: string; version: number; d: Uint8Array | null; data: Uint8Array }>(
    `select mime, filename, version, ${col} as d, data from media where id = $1 and status = 'active'`, [n],
  );
  const r = rows[0];
  if (!r) return new NextResponse("Not found", { status: 404 });
  const body = buf(r.d) ?? buf(r.data)!; // sizes smaller than the generated ones fall back to the original
  // Generated sizes are WebP (older uploads kept the original format); the original is served exactly as uploaded.
  const type = col !== "data" && r.mime !== "image/svg+xml" && isWebp(body) ? "image/webp" : r.mime;
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Disposition": `inline; filename="${r.filename.replace(/"/g, "")}"`,
    "X-Content-Type-Options": "nosniff",
  };
  if (r.mime === "image/svg+xml") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
  return new NextResponse(new Uint8Array(body), { headers });
}
