import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/server/db";
import { fail, parseBody, sameOrigin } from "@/lib/server/http";
import { markOrderPaid } from "@/lib/server/orders";
import { mockAllowed } from "@/lib/server/payments";

export const runtime = "nodejs";

const schema = z.object({ orderNumber: z.string().max(30), token: z.string().max(100), outcome: z.enum(["success", "decline"]).default("success") });

/**
 * Local-development stand-in for the Stripe webhook, only when no Stripe keys are configured and NODE_ENV is not production.
 * It runs the exact same markOrderPaid() path the real webhook uses.
 */
export async function POST(req: Request) {
  if (!mockAllowed()) return fail(404, "Not found");
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const p = await parseBody(req, schema);
  if ("res" in p) return p.res;
  const db = await getDb();
  const { rows } = await db.query<{ id: string; total_cents: number; payment_provider: string; status: string }>(
    "select id, total_cents, payment_provider, status from orders where number = $1 and lookup_token = $2",
    [p.data.orderNumber, p.data.token],
  );
  const o = rows[0];
  if (!o || o.payment_provider !== "mock") return fail(404, "Order not found");
  if (p.data.outcome === "decline") return fail(402, "Your card was declined (test).");
  const result = await markOrderPaid(o.id, o.total_cents, `mock_${o.id}`);
  return NextResponse.json({ result });
}
