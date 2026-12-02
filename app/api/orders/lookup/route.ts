import { NextResponse } from "next/server";
import { clientIp, fail, rateLimit } from "@/lib/server/http";
import { getOrderByLookup } from "@/lib/server/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/orders/lookup?order=BL-100001&token=... - guest order status (the unguessable token is the credential). */
export async function GET(req: Request) {
  if (!(await rateLimit(`lookup:${clientIp(req)}`, 60, 600))) return fail(429, "Too many requests");
  const u = new URL(req.url);
  const number = u.searchParams.get("order") ?? "";
  const token = u.searchParams.get("token") ?? "";
  if (!/^BL-\d{4,10}$/.test(number) || token.length < 10 || token.length > 100) return fail(404, "Order not found");
  const o = await getOrderByLookup(number, token);
  if (!o) return fail(404, "Order not found");
  return NextResponse.json(
    {
      number: o.number, status: o.status, paymentStatus: o.paymentStatus, email: o.email, createdAt: o.createdAt,
      lines: o.lines.map(({ productId, name, qty, lineCents }) => ({ productId, name, qty, lineCents })),
      subtotalCents: o.subtotalCents, discountCents: o.discountCents, shippingCents: o.shippingCents, taxCents: o.taxCents, totalCents: o.totalCents,
      shippingAddress: o.shippingAddress, tracking: o.tracking,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
