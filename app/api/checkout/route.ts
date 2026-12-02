import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/server/auth";
import { cartLinesSchema, priceCart } from "@/lib/server/commerce";
import { clientIp, fail, parseBody, rateLimit, sameOrigin } from "@/lib/server/http";
import { CheckoutError, cancelOrder, checkoutInput, createPendingOrder, expireStaleOrders, getOrderByLookup, startPayment } from "@/lib/server/orders";
import { mockAllowed, stripeEnabled } from "@/lib/server/payments";

export const runtime = "nodejs";

/** POST /api/checkout - validates, re-prices on the server, reserves stock, creates the order and the payment. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const ip = clientIp(req);
  // Card-testing / bot protection: few order creations per IP.
  if (!(await rateLimit(`checkout:${ip}`, 15, 600))) return fail(429, "Too many checkout attempts. Please wait a few minutes.");
  const p = await parseBody(req, checkoutInput.extend({ replaces: z.object({ orderNumber: z.string().max(30), token: z.string().max(100) }).optional() }));
  if ("res" in p) return p.res;
  if (p.data.website) return fail(400, "Rejected");
  if (!stripeEnabled() && !mockAllowed()) return fail(503, "Payments are temporarily unavailable.");

  await expireStaleOrders().catch(() => {}); // free abandoned reservations so real buyers aren't blocked
  const user = await getCurrentUser();
  try {
    // The buyer changed their details after a failed attempt: release the earlier unpaid order first so it cannot hold stock.
    if (p.data.replaces) {
      const prev = await getOrderByLookup(p.data.replaces.orderNumber, p.data.replaces.token);
      if (prev) await cancelOrder(prev.id, "Replaced by a new checkout attempt");
    }
    const { order } = await createPendingOrder(p.data, user?.id ?? null);
    const pay = await startPayment(order);
    return NextResponse.json({
      orderNumber: order.number,
      lookupToken: order.lookupToken,
      totalCents: order.totalCents,
      provider: pay.provider,
      clientSecret: pay.clientSecret,
      publishableKey: pay.publishableKey,
    });
  } catch (e) {
    if (e instanceof CheckoutError) return fail(e.status, e.message, e.detail);
    console.error("[checkout]", e);
    return fail(500, "We couldn't start your payment. You have not been charged.");
  }
}

const quoteSchema = z.object({
  lines: cartLinesSchema,
  promo: z.string().trim().max(40).nullish(),
  delivery: z.enum(["ground", "expedited"]).default("ground"),
  state: z.string().trim().max(2).nullish(),
});

/** PUT /api/checkout - price preview (subtotal, discount, shipping, tax, stock). Creates nothing. */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  if (!(await rateLimit(`quote:${clientIp(req)}`, 120, 60))) return fail(429, "Slow down");
  const p = await parseBody(req, quoteSchema);
  if ("res" in p) return p.res;
  return NextResponse.json(await priceCart(p.data));
}
