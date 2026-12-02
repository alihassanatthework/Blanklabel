import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { fail } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/stock?ids=a,b -> { [productId]: available }. Live availability for product pages and the cart. */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100);
  if (!ids.length) return fail(400, "ids is required");
  const db = await getDb();
  const { rows } = await db.query<{ id: string; available: number }>(
    `select p.id, greatest(i.on_hand - i.reserved - i.safety_stock, 0) as available
       from products p join inventory i on i.sku = p.sku where p.id = any($1::text[])`,
    [ids],
  );
  return NextResponse.json(Object.fromEntries(rows.map((r) => [r.id, r.available])), { headers: { "Cache-Control": "no-store" } });
}
