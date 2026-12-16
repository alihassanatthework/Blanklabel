import "server-only";
import Stripe from "stripe";

let client: Stripe | null = null;
export const stripeEnabled = () => !!process.env.STRIPE_SECRET_KEY;
export const stripe = () => (client ??= new Stripe(process.env.STRIPE_SECRET_KEY!));

/** Without Stripe keys (local dev only) a "mock" provider lets the full order flow run end to end. */
export const mockAllowed = () => !stripeEnabled() && process.env.NODE_ENV !== "production";

export interface PaymentHandle {
  provider: "stripe" | "mock";
  ref: string;
  clientSecret: string | null;
  publishableKey: string | null;
}

export async function createPayment(order: { id: string; number: string; totalCents: number; email: string }): Promise<PaymentHandle> {
  if (!stripeEnabled()) {
    if (!mockAllowed()) throw new Error("Payments are not configured");
    return { provider: "mock", ref: `mock_${order.id}`, clientSecret: null, publishableKey: null };
  }
  // Idempotency key tied to the order: a retried request can never create a second PaymentIntent.
  const pi = await stripe().paymentIntents.create(
    {
      amount: order.totalCents,
      currency: "usd",
      automatic_payment_methods: { enabled: true },
      receipt_email: order.email,
      description: `BlankLabels order ${order.number}`,
      metadata: { orderId: order.id, orderNumber: order.number },
    },
    { idempotencyKey: `order-pi-${order.id}` },
  );
  return { provider: "stripe", ref: pi.id, clientSecret: pi.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null };
}

export async function cancelPayment(provider: string | null, ref: string | null) {
  if (provider !== "stripe" || !ref || !stripeEnabled()) return;
  await stripe().paymentIntents.cancel(ref).catch(() => {});
}

export async function refundPayment(order: { id: string; paymentProvider: string | null; paymentRef: string | null }, amountCents: number, key: string) {
  if (order.paymentProvider === "stripe" && order.paymentRef) {
    // Tagged so the webhook can tell a refund made here from one made in the Stripe dashboard.
    const r = await stripe().refunds.create({ payment_intent: order.paymentRef, amount: amountCents, metadata: { source: "admin" } }, { idempotencyKey: key });
    return r.id;
  }
  return `mock_refund_${key}`;
}

/** Everything Stripe has refunded on a payment, and whether a refund from our own admin was created in the last 90 seconds. */
export async function stripeRefundSummary(paymentIntentId: string): Promise<{ totalCents: number; recentAdmin: boolean }> {
  const list = await stripe().refunds.list({ payment_intent: paymentIntentId, limit: 100 });
  const live = list.data.filter((r) => r.status === "succeeded" || r.status === "pending");
  const since = Date.now() / 1000 - 90;
  return {
    totalCents: live.reduce((n, r) => n + r.amount, 0),
    recentAdmin: live.some((r) => r.metadata?.source === "admin" && r.created > since),
  };
}
