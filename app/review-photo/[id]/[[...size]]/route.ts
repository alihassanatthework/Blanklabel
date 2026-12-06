import { NextResponse } from "next/server";
import { can, getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { buf } from "@/lib/server/media";

export const runtime = "nodejs";

/** A customer's review photo: /review-photo/5 (display size) or /review-photo/5/thumb. Public only once the review is approved;
 *  staff who moderate reviews can see photos of pending reviews too. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; size?: string[] }> }) {
  const { id, size } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return new NextResponse("Not found", { status: 404 });
  const col = size?.[0] === "thumb" ? "thumb" : "data";
  const db = await getDb();
  const { rows } = await db.query<{ d: Uint8Array; status: string }>(
    `select ph.${col} as d, r.status from review_photos ph join reviews r on r.id = ph.review_id where ph.id = $1`, [n],
  );
  const r = rows[0];
  if (!r) return new NextResponse("Not found", { status: 404 });
  const approved = r.status === "approved";
  if (!approved && !(await can(await getCurrentUser(), "reviews"))) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(buf(r.d)!), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": approved ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
