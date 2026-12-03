import { NextResponse } from "next/server";
import { apiAuth } from "@/lib/server/apikeys";
import { getDb } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const a = await apiAuth(req, "read");
  if ("res" in a) return a.res;
  const u = new URL(req.url);
  const per = Math.min(100, Math.max(1, Number(u.searchParams.get("per_page")) || 20)), page = Math.max(1, Number(u.searchParams.get("page")) || 1), status = u.searchParams.get("status");
  const { rows } = await (await getDb()).query(
    `select number, status, payment_status, email, total_cents, subtotal_cents, shipping_cents, tax_cents, discount_cents, refunded_cents, created_at, paid_at, lines from orders where trashed_at is null and ($3::text is null or status = $3) order by created_at desc limit $1 offset $2`, [per, (page - 1) * per, status]);
  return NextResponse.json({ page, per_page: per, items: rows });
}
