import "server-only";
import { getDb, type Queryable } from "./db";
import { notifyOrder } from "./emails";
import { cancelOrder, mapOrder, type OrderRow } from "./orders";
import { refundPayment } from "./payments";
import { requestReviews } from "./reviews";
import { audit } from "./http";
import { dispatch } from "./webhooks";

export const ORDER_STATUSES = ["pending_payment", "processing", "on_hold", "shipped", "delivered", "cancelled", "refunded", "failed", "needs_review", "draft"] as const;
export const STATUS_LABEL: Record<string, string> = { pending_payment: "Pending payment", paid: "Paid (to process)", processing: "Processing", on_hold: "On hold", shipped: "Shipped", delivered: "Completed", cancelled: "Cancelled", refunded: "Refunded", failed: "Failed", needs_review: "Needs review", draft: "Draft" };
/** Allowed next statuses (transition map). */
export const TRANSITIONS: Record<string, string[]> = {
  draft: ["pending_payment", "on_hold", "cancelled"],
  pending_payment: ["on_hold", "cancelled", "failed"],
  paid: ["processing", "on_hold", "shipped", "delivered", "cancelled"],
  processing: ["on_hold", "shipped", "delivered", "cancelled"],
  on_hold: ["processing", "cancelled"],
  shipped: ["delivered", "processing"],
  delivered: ["processing"],
  needs_review: ["processing", "cancelled", "on_hold"],
  cancelled: [], refunded: [], failed: ["pending_payment"],
};

export async function getOrder(q: Queryable, number: string): Promise<OrderRow | null> {
  const { rows } = await q.query<Parameters<typeof mapOrder>[0]>("select * from orders where number = $1", [number]);
  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function addNote(orderId: string, note: string, opts: { customer?: boolean; system?: boolean; author?: string }) {
  const db = await getDb();
  await db.query("insert into order_notes(order_id, note, customer_note, system, author) values($1,$2,$3,$4,$5)", [orderId, note.slice(0, 4000), !!opts.customer, !!opts.system, opts.author ?? null]);
  if (opts.customer) {
    const o = mapOrder((await db.query<Parameters<typeof mapOrder>[0]>("select * from orders where id = $1", [orderId])).rows[0]);
    await notifyOrder("customer_note", o, { note });
  }
}

/** Return the stock of every line to inventory (after cancelling a paid order). */
async function restockLines(t: Queryable, o: OrderRow, userId: string | null, reason: string) {
  const bySku = new Map<string, number>();
  for (const l of o.lines) bySku.set(l.sku, (bySku.get(l.sku) ?? 0) + (l.units ?? l.qty * (l.option ?? 1)));
  for (const [sku, units] of bySku) {
    await t.query("update inventory set on_hand = on_hand + $2 where sku = $1", [sku, units]);
    await t.query("insert into inventory_movements(sku, qty, type, ref_type, ref_id, user_id, note) values($1,$2,'cancel','order',$3,$4,$5)", [sku, units, o.id, userId, reason]);
  }
}

/** Change an order's status with the correct stock movement, system note and customer email. */
export async function setStatus(number: string, to: string, by: { id: string; email: string }): Promise<string | null> {
  const db = await getDb();
  const o = await getOrder(db, number);
  if (!o) return "Order not found.";
  if (o.status === to) return null;
  if (!(TRANSITIONS[o.status] ?? []).includes(to)) return `An order that is ${STATUS_LABEL[o.status] ?? o.status} cannot become ${STATUS_LABEL[to] ?? to}.`;
  const paid = o.paymentStatus === "paid" || o.paymentStatus === "partially_refunded";
  if (to === "cancelled" && o.status === "pending_payment") await cancelOrder(o.id, `Cancelled by ${by.email}`);
  else {
    await db.tx(async (t) => {
      if (to === "cancelled" && paid && o.status !== "refunded") await restockLines(t, o, by.id || null, `Order ${number} cancelled`);
      await t.query(`update orders set status = $2, timeline = timeline || $3::jsonb where id = $1`, [o.id, to, JSON.stringify([{ at: new Date().toISOString(), event: `Status changed to ${STATUS_LABEL[to] ?? to}`, by: by.email }])]);
    });
  }
  await db.query("insert into order_notes(order_id, note, system, author) values($1,$2,true,$3)", [o.id, `Status changed from ${STATUS_LABEL[o.status] ?? o.status} to ${STATUS_LABEL[to] ?? to}.`, by.email]);
  const fresh = (await getOrder(db, number))!;
  const mail: Record<string, string> = { processing: "processing", on_hold: "on_hold", delivered: "completed" };
  if (mail[to]) await notifyOrder(mail[to], fresh);
  if (to === "delivered") await requestReviews(fresh);
  if (to === "cancelled") await notifyOrder("cancelled_order", fresh);
  if (to === "failed") await notifyOrder("failed_order", fresh);
  await audit(by.id || null, "order.status", "order", number, { status: o.status }, { status: to });
  await dispatch("order.updated", { number, status: to, previous: o.status });
  return null;
}

export interface RefundInput { lines: { index: number; qty: number }[]; amountCents: number; reason: string; method: "gateway" | "manual"; restock: boolean; by: { id: string; email: string } }
export async function refundAdvanced(number: string, r: RefundInput): Promise<string | null> {
  const db = await getDb();
  const o = await getOrder(db, number);
  if (!o) return "Order not found.";
  if (o.paymentStatus !== "paid" && o.paymentStatus !== "partially_refunded") return "This order has no captured payment to refund.";
  const remaining = o.totalCents - o.refundedCents;
  if (!(r.amountCents > 0) || r.amountCents > remaining) return `Refund must be between $0.01 and $${(remaining / 100).toFixed(2)}.`;
  let ref = "manual";
  if (r.method === "gateway") {
    try { ref = await refundPayment(o, r.amountCents, `refund-${o.id}-${o.refundedCents + r.amountCents}`); }
    catch (e) { return `The payment provider refused the refund: ${e instanceof Error ? e.message : "error"}`; }
  }
  const total = o.refundedCents + r.amountCents, full = total >= o.totalCents;
  await db.tx(async (t) => {
    const credit = (await t.query<{ n: number }>("select nextval('credit_seq')::int as n")).rows[0].n;
    await t.query("insert into refunds(order_id, amount_cents, reason, lines, restock, method, credit_no, by_user) values($1,$2,$3,$4::jsonb,$5,$6,$7,$8)", [o.id, r.amountCents, r.reason, JSON.stringify(r.lines), r.restock, r.method, credit, r.by.id]);
    await t.query(`update orders set refunded_cents = $2, payment_status = $3, status = case when $4 then 'refunded' else status end, timeline = timeline || $5::jsonb where id = $1`,
      [o.id, total, full ? "refunded" : "partially_refunded", full, JSON.stringify([{ at: new Date().toISOString(), event: `Refunded $${(r.amountCents / 100).toFixed(2)} (${ref}): ${r.reason}`, by: r.by.email }])]);
    if (r.restock) {
      for (const sel of r.lines) {
        const l = o.lines[sel.index];
        if (!l || sel.qty <= 0) continue;
        const units = (l.option ?? 1) * Math.min(sel.qty, l.qty);
        await t.query("update inventory set on_hand = on_hand + $2 where sku = $1", [l.sku, units]);
        await t.query("insert into inventory_movements(sku, qty, type, ref_type, ref_id, user_id, note) values($1,$2,'return','order',$3,$4,$5)", [l.sku, units, o.id, r.by.id, `Refund: ${r.reason}`]);
      }
    }
    await t.query("insert into order_notes(order_id, note, system, author) values($1,$2,true,$3)", [o.id, `Refunded $${(r.amountCents / 100).toFixed(2)} (${r.method}). ${r.reason}${r.restock ? " Items restocked." : ""}`, r.by.email]);
  });
  await notifyOrder("refunded", (await getOrder(db, number))!, { note: r.reason });
  await dispatch("order.refunded", { number, amount_cents: r.amountCents, reason: r.reason });
  await audit(r.by.id, "order.refund", "order", number, undefined, { amount: r.amountCents, method: r.method });
  return null;
}

export async function ensureInvoiceNo(orderId: string): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ invoice_no: number }>("update orders set invoice_no = coalesce(invoice_no, nextval('invoice_seq')) where id = $1 returning invoice_no", [orderId]);
  return rows[0].invoice_no;
}

/** Recalculate totals from lines, fees, shipping, tax and discount. */
export const recalc = (o: { lines: { lineCents: number }[]; fees: { cents: number }[]; discountCents: number; shippingCents: number; taxCents: number }) => {
  const subtotal = o.lines.reduce((s, l) => s + l.lineCents, 0);
  const fees = o.fees.reduce((s, f) => s + f.cents, 0);
  return { subtotalCents: subtotal, totalCents: Math.max(0, subtotal + fees - o.discountCents + o.shippingCents + o.taxCents) };
};
