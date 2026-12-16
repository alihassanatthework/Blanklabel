// Refunds made in the Stripe dashboard are recorded once on the order. Run: npm run test:stripe
// Uses DATABASE_URL when set, otherwise the embedded in-memory Postgres.
import assert from "node:assert/strict";
import { getDb } from "../lib/server/db";
import { noteOnPaymentRef, recordStripeRefund } from "../lib/server/order-admin";
import { checkoutInput, createPendingOrder, markOrderPaid } from "../lib/server/orders";

const db = await getDb();
const { rows } = await db.query<{ id: string; sku: string }>("select id, sku from products order by id limit 1");
await db.query("update inventory set on_hand = 50, reserved = 0 where sku = $1", [rows[0].sku]);
const input = checkoutInput.parse({
  phone: "", firstName: "Test", lastName: "Buyer", company: "", address: "1 Main St", city: "Charlotte", state: "NC", zip: "28217",
  delivery: "ground", email: "buyer@example.com", lines: [{ productId: rows[0].id, qty: 1 }],
});
const { order } = await createPendingOrder(input, null);
await db.query("update orders set payment_provider = 'stripe', payment_ref = 'pi_dash' where id = $1", [order.id]); // checkout stores this when the payment is created
assert.equal(await markOrderPaid(order.id, order.totalCents, "pi_dash"), "paid");
const state = async () => (await db.query<{ refunded_cents: number; payment_status: string; status: string }>("select refunded_cents, payment_status, status from orders where id = $1", [order.id])).rows[0];
const refundRows = async () => Number((await db.query<{ n: string }>("select count(*) n from refunds where order_id = $1", [order.id])).rows[0].n);

const part = Math.floor(order.totalCents / 3);
assert.equal(await recordStripeRefund("pi_dash", part, false), "recorded");
assert.deepEqual(await state(), { refunded_cents: part, payment_status: "partially_refunded", status: "paid" });
console.log("PASS partial refund in Stripe recorded");

assert.equal(await recordStripeRefund("pi_dash", part, false), "none");
assert.equal(await refundRows(), 1);
console.log("PASS same event delivered again: nothing added");

await assert.rejects(recordStripeRefund("pi_dash", order.totalCents, true), /still being saved/);
assert.equal((await state()).refunded_cents, part);
assert.equal(await refundRows(), 1);
console.log("PASS admin refund still saving: nothing recorded, retried later");

assert.equal(await recordStripeRefund("pi_dash", order.totalCents + 999, false), "recorded");
assert.deepEqual(await state(), { refunded_cents: order.totalCents, payment_status: "refunded", status: "refunded" });
assert.equal(await refundRows(), 2);
console.log("PASS rest refunded: order marked refunded, never above the order total");

assert.equal(await recordStripeRefund("pi_unknown", 100, false), "unknown");
assert.equal(await noteOnPaymentRef("pi_unknown", "x"), null);
assert.equal(await noteOnPaymentRef("pi_dash", "Dispute dp_1 opened (fraudulent)."), order.number);
console.log("PASS unknown payment ignored, dispute note added to the order");
process.exit(0);
