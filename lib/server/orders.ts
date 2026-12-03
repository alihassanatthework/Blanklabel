import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { cartLinesSchema, priceCart, US_STATES, type Quote } from "./commerce";
import { getDb, type Queryable } from "./db";
import { dispatch } from "./webhooks";
import { sendOrderConfirmation, sendStaffNotice } from "./email";
import { commitReservations, OutOfStockError, releaseReservations, reserveStock, StockShortageError } from "./inventory";
import { cancelPayment, createPayment, refundPayment, type PaymentHandle } from "./payments";
import { getSettings } from "./settings";

const phone = z.string().trim().max(30).refine((v) => v === "" || /^[0-9+()\-.\s]{7,20}$/.test(v), "Enter a valid phone number");

export const checkoutInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  phone,
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  company: z.string().trim().max(120).optional().default(""),
  address: z.string().trim().min(3, "Street address is required").max(200),
  city: z.string().trim().min(2, "City is required").max(100),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .length(2, "Use a 2-letter state code")
    .refine((s) => US_STATES.has(s), "We only ship within the US"),
  zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "Enter a 5-digit ZIP"),
  delivery: z.enum(["ground", "expedited"]),
  lines: cartLinesSchema,
  promo: z.string().trim().max(40).nullish(),
  website: z.string().max(0).optional(), // honeypot
});
export type CheckoutInput = z.infer<typeof checkoutInput>;

export interface OrderRow {
  id: string;
  number: string;
  lookupToken: string;
  userId: string | null;
  email: string;
  status: string;
  paymentStatus: string;
  /** qty = quantity of the option; option/units are base units per option and in total (absent on orders placed before options). */
  lines: { productId: string; sku: string; name: string; qty: number; unitCents: number; lineCents: number; option?: number; optionLabel?: string; units?: number }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  refundedCents: number;
  promoCode: string | null;
  delivery: string;
  customer: { firstName: string; lastName: string; company: string; phone: string; email: string };
  shippingAddress: { name: string; line1: string; city: string; state: string; zip: string };
  paymentProvider: string | null;
  paymentRef: string | null;
  tracking: { carrier: string; number: string; at: string }[];
  timeline: { at: string; event: string; by?: string }[];
  createdAt: string;
  paidAt: string | null;
}

interface RawOrder {
  id: string; number: string; lookup_token: string; user_id: string | null; email: string; status: string; payment_status: string;
  lines: OrderRow["lines"]; subtotal_cents: number; discount_cents: number; shipping_cents: number; tax_cents: number; total_cents: number;
  refunded_cents: number; promo_code: string | null; delivery: string; customer: OrderRow["customer"]; shipping_address: OrderRow["shippingAddress"];
  payment_provider: string | null; payment_ref: string | null; tracking: OrderRow["tracking"]; timeline: OrderRow["timeline"];
  created_at: Date; paid_at: Date | null;
}

export const mapOrder = (r: RawOrder): OrderRow => ({
  id: r.id, number: r.number, lookupToken: r.lookup_token, userId: r.user_id, email: r.email, status: r.status, paymentStatus: r.payment_status,
  lines: r.lines, subtotalCents: r.subtotal_cents, discountCents: r.discount_cents, shippingCents: r.shipping_cents, taxCents: r.tax_cents,
  totalCents: r.total_cents, refundedCents: r.refunded_cents, promoCode: r.promo_code, delivery: r.delivery, customer: r.customer,
  shippingAddress: r.shipping_address, paymentProvider: r.payment_provider, paymentRef: r.payment_ref, tracking: r.tracking, timeline: r.timeline,
  createdAt: new Date(r.created_at).toISOString(), paidAt: r.paid_at ? new Date(r.paid_at).toISOString() : null,
});

const event = (e: string, by?: string) => JSON.stringify([{ at: new Date().toISOString(), event: e, ...(by ? { by } : {}) }]);

export class CheckoutError extends Error {
  constructor(message: string, public status = 409, public detail?: Record<string, unknown>) {
    super(message);
  }
}

/**
 * Creates the pending order and reserves stock in ONE transaction. Prices come from the database, never the client.
 * If any line is short, nothing is reserved and nothing is created.
 */
export async function createPendingOrder(input: CheckoutInput, userId: string | null): Promise<{ order: OrderRow; quote: Quote }> {
  // Free stock held by abandoned checkouts first: on Vercel Hobby the expiry cron can only run once a day.
  await expireStaleOrders().catch(() => {});
  const db = await getDb();
  const settings = await getSettings(db);
  try {
    return await db.tx(async (t) => {
      const quote = await priceCart({ lines: input.lines, promo: input.promo, delivery: input.delivery, state: input.state, email: input.email }, t);
      if (quote.lines.length === 0) throw new CheckoutError("Those products are no longer available.", 409);
      if (quote.promo && !quote.promo.valid) throw new CheckoutError(quote.promo.message, 422, { field: "promo" });
      const short = quote.lines.filter((l) => !l.ok);
      if (short.length)
        throw new CheckoutError("Some items just sold out or have limited stock.", 409, {
          stock: short.map((l) => ({ productId: l.productId, option: l.option, name: l.name, requested: l.units, available: l.available })),
        });

      if (quote.promo?.valid) {
        const u = await t.query("update promo_codes set used = used + 1, used_by = used_by || to_jsonb($2::text) where code = $1 and (usage_limit is null or used < usage_limit)", [quote.promo.code, input.email.trim().toLowerCase()]);
        if (u.rowCount === 0) throw new CheckoutError("That code has reached its usage limit.", 422, { field: "promo" });
      }

      const lookupToken = randomBytes(18).toString("base64url");
      const expires = new Date(Date.now() + settings.inventory.reservationMinutes * 60_000);
      const customer = { firstName: input.firstName, lastName: input.lastName, company: input.company, phone: input.phone, email: input.email };
      const address = { name: `${input.firstName} ${input.lastName}`, line1: input.address, city: input.city, state: input.state, zip: input.zip };
      const { rows } = await t.query<RawOrder>(
        `insert into orders(number, lookup_token, user_id, email, lines, subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents,
                            promo_code, delivery, customer, shipping_address, expires_at, timeline)
         values('BL-' || nextval('order_seq'), $1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15::jsonb)
         returning *`,
        [
          lookupToken, userId, input.email, JSON.stringify(
            quote.lines.map(({ productId, sku, name, qty, option, optionLabel, units, unitCents, lineCents }) => ({
              productId, sku, name, qty, option, optionLabel, units, unitCents, lineCents,
            })),
          ),
          quote.subtotalCents, quote.discountCents, quote.shippingCents, quote.taxCents, quote.totalCents,
          quote.promo?.valid ? quote.promo.code : null, input.delivery, JSON.stringify(customer), JSON.stringify(address), expires, event("Order created, awaiting payment"),
        ],
      );
      const order = mapOrder(rows[0]);
      // Stock is held in base units (sheets, cases ...): one reservation per SKU for all its option lines.
      const unitsBySku = new Map<string, number>();
      for (const l of quote.lines) unitsBySku.set(l.sku, (unitsBySku.get(l.sku) ?? 0) + l.units);
      await reserveStock(t, order.id, [...unitsBySku].map(([sku, qty]) => ({ sku, qty })));
      return { order, quote };
    });
  } catch (e) {
    if (e instanceof OutOfStockError) throw new CheckoutError("Some items just sold out. Please review your cart.", 409);
    throw e;
  }
}

/** Attach a payment to a pending order. If the gateway fails the order and its reservation are rolled back. */
export async function startPayment(order: OrderRow): Promise<PaymentHandle> {
  const db = await getDb();
  try {
    const handle = await createPayment({ id: order.id, number: order.number, totalCents: order.totalCents, email: order.email });
    await db.query("update orders set payment_provider = $2, payment_ref = $3 where id = $1", [order.id, handle.provider, handle.ref]);
    return handle;
  } catch (e) {
    await cancelOrder(order.id, "Payment could not be started");
    throw e;
  }
}

/** Cancel an unpaid order, release its reserved stock and return its promo use. Safe to call repeatedly. */
export async function cancelOrder(orderId: string, reason: string, q?: Queryable): Promise<boolean> {
  const run = async (t: Queryable) => {
    const { rows } = await t.query<{ promo_code: string | null; payment_provider: string | null; payment_ref: string | null }>(
      `update orders set status = 'cancelled', payment_status = 'failed', timeline = timeline || $2::jsonb
        where id = $1 and status = 'pending_payment' returning promo_code, payment_provider, payment_ref`,
      [orderId, event(reason)],
    );
    if (!rows[0]) return null;
    await releaseReservations(t, orderId);
    if (rows[0].promo_code) await t.query("update promo_codes set used = greatest(used - 1, 0) where code = $1", [rows[0].promo_code]);
    return rows[0];
  };
  const db = await getDb();
  const done = q ? await run(q) : await db.tx(run);
  if (done) await cancelPayment(done.payment_provider, done.payment_ref);
  return !!done;
}

/** Cancel every unpaid order whose reservation window has passed (run by the cron route and opportunistically at checkout). */
export async function expireStaleOrders(): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ id: string }>("select id from orders where status = 'pending_payment' and expires_at < now() limit 200");
  let n = 0;
  for (const r of rows) if (await cancelOrder(r.id, "Payment window expired")) n++;
  return n;
}

/**
 * Mark an order paid. Called ONLY from a verified webhook (or the dev mock). Idempotent.
 * Commits the stock; if the reservation had expired and stock is gone, the order goes to review and is refunded.
 */
export async function markOrderPaid(orderId: string, paidCents: number, providerRef: string): Promise<"paid" | "already" | "refunded" | "mismatch"> {
  const db = await getDb();
  let outcome: "paid" | "already" | "refunded" | "mismatch" = "already";
  let paidOrder: OrderRow | null = null;
  try {
    await db.tx(async (t) => {
      const { rows } = await t.query<RawOrder>("select * from orders where id = $1 for update", [orderId]);
      if (!rows[0]) throw new Error(`Order ${orderId} not found`);
      const o = mapOrder(rows[0]);
      if (o.paymentStatus === "paid" || o.paymentStatus === "refunded" || o.paymentStatus === "partially_refunded") return;
      if (paidCents !== o.totalCents) {
        await t.query(`update orders set status = 'needs_review', payment_status = 'paid', paid_at = now(), timeline = timeline || $2::jsonb where id = $1`, [
          orderId,
          event(`Amount mismatch: paid ${paidCents}, expected ${o.totalCents}`),
        ]);
        outcome = "mismatch";
        return;
      }
      await commitReservations(t, orderId);
      await t.query(`update orders set status = 'paid', payment_status = 'paid', paid_at = now(), expires_at = null, timeline = timeline || $2::jsonb where id = $1`, [
        orderId,
        event(`Payment received (${providerRef})`),
      ]);
      outcome = "paid";
      paidOrder = { ...o, status: "paid" };
    });
  } catch (e) {
    if (!(e instanceof StockShortageError)) throw e;
    // Money was taken but the last units went to someone else while this payment was pending.
    await db.query(`update orders set status = 'needs_review', payment_status = 'paid', paid_at = now(), timeline = timeline || $2::jsonb where id = $1`, [
      orderId,
      event(`Paid after reservation expired and stock sold out (${e.skus.join(", ")}). Auto-refund started.`),
    ]);
    await refundOrder(orderId, null, "auto: oversold after expiry", null).catch((err) => console.error("[orders] auto-refund failed", err));
    outcome = "refunded";
    await sendStaffNotice(`Order auto-refunded (sold out): ${orderId}`, `Payment ${providerRef} arrived after stock was gone: ${e.skus.join(", ")}.`);
  }
  if (paidOrder) {
    const o: OrderRow = paidOrder;
    await sendOrderConfirmation({
      number: o.number, email: o.email, lookupToken: o.lookupToken, subtotalCents: o.subtotalCents, discountCents: o.discountCents,
      shippingCents: o.shippingCents, taxCents: o.taxCents, totalCents: o.totalCents, address: o.shippingAddress,
      lines: o.lines.map((l) => ({ name: l.name, qty: l.qty, lineCents: l.lineCents })),
    });
    await dispatch("order.paid", { number: o.number, total_cents: o.totalCents, email: o.email, lines: o.lines });
    await sendStaffNotice(`New order ${o.number}`, `${o.customer.firstName} ${o.customer.lastName} - $${(o.totalCents / 100).toFixed(2)} - ${o.lines.length} line(s)`);
  }
  return outcome;
}

/** Full or partial refund through the original gateway. amountCents null = refund whatever is left. */
export async function refundOrder(orderId: string, amountCents: number | null, reason: string, userId: string | null, restock = false) {
  const db = await getDb();
  const { rows } = await db.query<RawOrder>("select * from orders where id = $1", [orderId]);
  if (!rows[0]) throw new Error("Order not found");
  const o = mapOrder(rows[0]);
  if (o.paymentStatus !== "paid" && o.paymentStatus !== "partially_refunded") throw new Error("Order has no captured payment to refund");
  const remaining = o.totalCents - o.refundedCents;
  const amount = amountCents ?? remaining;
  if (amount <= 0 || amount > remaining) throw new Error(`Refund must be between 1 and ${remaining} cents`);
  const refundNo = o.refundedCents + amount;
  const refundId = await refundPayment(o, amount, `refund-${o.id}-${refundNo}`);
  const full = refundNo >= o.totalCents;
  await db.tx(async (t) => {
    await t.query(
      `update orders set refunded_cents = $2, payment_status = $3, status = case when $4 then 'refunded' else status end, timeline = timeline || $5::jsonb where id = $1`,
      [orderId, refundNo, full ? "refunded" : "partially_refunded", full, event(`Refunded $${(amount / 100).toFixed(2)} (${refundId}): ${reason}`, userId ?? undefined)],
    );
    if (restock && full) {
      for (const l of o.lines) {
        const units = l.units ?? l.qty; // base units; orders placed before options stored units in qty
        await t.query("update inventory set on_hand = on_hand + $2 where sku = $1", [l.sku, units]);
        await t.query("insert into inventory_movements(sku, qty, type, ref_type, ref_id, user_id, note) values($1,$2,'return','order',$3,$4,$5)", [l.sku, units, orderId, userId, reason]);
      }
    }
  });
}

export async function getOrderByLookup(number: string, token: string): Promise<OrderRow | null> {
  const db = await getDb();
  const { rows } = await db.query<RawOrder>("select * from orders where number = $1 and lookup_token = $2", [number, token]);
  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function getOrdersForUser(userId: string): Promise<OrderRow[]> {
  const db = await getDb();
  const { rows } = await db.query<RawOrder>("select * from orders where user_id = $1 and status <> 'pending_payment' and status <> 'cancelled' order by created_at desc limit 100", [userId]);
  return rows.map(mapOrder);
}
