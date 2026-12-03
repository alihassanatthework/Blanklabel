import { NextResponse } from "next/server";
import { apiAuth } from "@/lib/server/apikeys";
import { getDb } from "@/lib/server/db";
import { setStatus } from "@/lib/server/order-admin";

export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ number: string }> }) {
  const a = await apiAuth(req, "read");
  if ("res" in a) return a.res;
  const { rows } = await (await getDb()).query("select number, status, payment_status, email, customer, shipping_address, lines, subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, refunded_cents, tracking, created_at, paid_at from orders where number = $1", [(await ctx.params).number]);
  return rows[0] ? NextResponse.json(rows[0]) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
/** PATCH { "status": "shipped" } updates the order status (write key). */
export async function PATCH(req: Request, ctx: { params: Promise<{ number: string }> }) {
  const a = await apiAuth(req, "write");
  if ("res" in a) return a.res;
  const b = (await req.json().catch(() => null)) as { status?: string } | null;
  if (!b?.status) return NextResponse.json({ error: "status is required" }, { status: 422 });
  const err = await setStatus((await ctx.params).number, b.status, { id: "", email: "api" });
  return err ? NextResponse.json({ error: err }, { status: 422 }) : NextResponse.json({ ok: true });
}
