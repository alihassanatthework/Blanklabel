import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getDb } from "@/lib/server/db";
import { sendStaffNotice } from "@/lib/server/email";
import { cancelOrder, markOrderPaid } from "@/lib/server/orders";
import { stripe, stripeEnabled } from "@/lib/server/payments";

export const runtime = "nodejs";

/**
 * Stripe webhook. The ONLY place a Stripe order becomes paid.
 * Signature is verified against the raw body; each event id is stored in the same transaction as its effects
 * so a redelivered event is a no-op.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeEnabled() || !secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const sig = req.headers.get("stripe-signature");
  if (!sig) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), sig, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const db = await getDb();
  const fresh = await db.query("insert into webhook_events(provider, event_id, type) values('stripe',$1,$2) on conflict do nothing", [event.id, event.type]);
  if (fresh.rowCount === 0) return NextResponse.json({ received: true, duplicate: true });

  try {
    if (event.type === "payment_intent.succeeded") {
      const pi = event.data.object as Stripe.PaymentIntent;
      const orderId = pi.metadata?.orderId;
      if (orderId) await markOrderPaid(orderId, pi.amount_received, pi.id);
    } else if (event.type === "payment_intent.payment_failed") {
      // A decline is retryable by the buyer on the same PaymentIntent, so keep the reservation until it expires.
      const pi = event.data.object as Stripe.PaymentIntent;
      console.warn("[stripe] payment failed", pi.id, pi.last_payment_error?.message);
    } else if (event.type === "payment_intent.canceled") {
      const pi = event.data.object as Stripe.PaymentIntent;
      if (pi.metadata?.orderId) await cancelOrder(pi.metadata.orderId, "Payment canceled");
    } else if (event.type === "charge.dispute.created") {
      const d = event.data.object as Stripe.Dispute;
      await sendStaffNotice("Stripe dispute opened", `Dispute ${d.id} for charge ${d.charge}, amount ${d.amount / 100} ${d.currency}. Reason: ${d.reason}. Respond in the Stripe dashboard.`);
    }
  } catch (e) {
    // Processing failed: forget the event id so Stripe's retry is processed again.
    await db.query("delete from webhook_events where provider = 'stripe' and event_id = $1", [event.id]);
    console.error("[stripe webhook]", event.type, e);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
