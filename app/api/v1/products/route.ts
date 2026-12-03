import { NextResponse } from "next/server";
import { apiAuth } from "@/lib/server/apikeys";
import { getDb } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const a = await apiAuth(req, "read");
  if ("res" in a) return a.res;
  const u = new URL(req.url);
  const per = Math.min(100, Math.max(1, Number(u.searchParams.get("per_page")) || 20)), page = Math.max(1, Number(u.searchParams.get("page")) || 1);
  const { rows } = await (await getDb()).query<{ id: string; status: string; data: { sku: string; name: string; slug: string; tiers: unknown[] }; avail: number | null }>(
    `select p.id, p.status, p.data, (i.on_hand - i.reserved - i.safety_stock)::int as avail from products p left join inventory i on i.sku = p.sku where p.trashed_at is null order by p.id limit $1 offset $2`, [per, (page - 1) * per]);
  return NextResponse.json({ page, per_page: per, items: rows.map((r) => ({ id: r.id, sku: r.data.sku, name: r.data.name, slug: r.data.slug, status: r.status, available: r.avail, options: r.data.tiers })) });
}
