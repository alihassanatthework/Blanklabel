// Concurrency test for the stock reservation logic. Run: npm run test:stock
// Uses DATABASE_URL when set (real Postgres), otherwise the embedded in-memory Postgres.
import assert from "node:assert/strict";
import { getDb } from "../lib/server/db";
import { adjustStock } from "../lib/server/inventory";
import { cancelOrder, checkoutInput, createPendingOrder, expireStaleOrders, markOrderPaid, refundOrder } from "../lib/server/orders";

const db = await getDb();
const { rows } = await db.query<{ id: string; sku: string }>("select id, sku from products order by id limit 2");
const [p1, p2] = rows;

const base = {
  phone: "", firstName: "Test", lastName: "Buyer", company: "", address: "1 Main St", city: "Charlotte", state: "NC", zip: "28217",
  delivery: "ground" as const,
};
const input = (n: number, productId: string, qty = 1) =>
  checkoutInput.parse({ ...base, email: `buyer${n}@example.com`, lines: [{ productId, qty }] });

const avail = async (sku: string) =>
  (await db.query<{ a: number; r: number; o: number }>("select on_hand - reserved - safety_stock as a, reserved as r, on_hand as o from inventory where sku=$1", [sku])).rows[0];

async function setStock(sku: string, onHand: number) {
  await db.query("update inventory set on_hand=$2, reserved=0 where sku=$1", [sku, onHand]);
}

// 1. Two (and 25) buyers race for the last unit: exactly one wins.
await setStock(p1.sku, 1);
const results = await Promise.allSettled(Array.from({ length: 25 }, (_, i) => createPendingOrder(input(i, p1.id), null)));
const won = results.filter((r) => r.status === "fulfilled");
assert.equal(won.length, 1, `expected exactly 1 winner, got ${won.length}`);
assert.equal((await avail(p1.sku)).a, 0);
assert.equal((await avail(p1.sku)).r, 1);
console.log("PASS 25 concurrent buyers, 1 unit -> 1 order, 24 rejected");

// 2. Winner pays: stock is committed once, even if the webhook is delivered twice.
const order = (won[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof createPendingOrder>>>).value.order;
assert.equal(await markOrderPaid(order.id, order.totalCents, "pi_test"), "paid");
assert.equal(await markOrderPaid(order.id, order.totalCents, "pi_test"), "already");
const after = await avail(p1.sku);
assert.deepEqual([after.o, after.r], [0, 0]);
console.log("PASS paid once, duplicate webhook ignored, on_hand=0 reserved=0");

// 3. Abandoned order: expiry releases stock for the next buyer.
await setStock(p1.sku, 1);
const abandoned = (await createPendingOrder(input(100, p1.id), null)).order;
await assert.rejects(createPendingOrder(input(101, p1.id), null), /sold out/i);
await db.query("update orders set expires_at = now() - interval '1 minute' where id=$1", [abandoned.id]);
assert.ok((await expireStaleOrders()) >= 1);
assert.equal((await avail(p1.sku)).a, 1);
const next = (await createPendingOrder(input(102, p1.id), null)).order;
console.log("PASS expired reservation released, next buyer can order");

// 4. Late payment on an expired order after the stock went to someone else -> auto-refund, never oversold.
await db.query("update orders set expires_at = now() - interval '1 minute' where id=$1", [next.id]);
await expireStaleOrders();
const winner = (await createPendingOrder(input(103, p1.id), null)).order;
assert.equal(await markOrderPaid(winner.id, winner.totalCents, "pi_winner"), "paid");
assert.equal(await markOrderPaid(next.id, next.totalCents, "pi_late"), "refunded");
const lateRow = (await db.query<{ status: string; payment_status: string }>("select status, payment_status from orders where id=$1", [next.id])).rows[0];
assert.deepEqual(lateRow, { status: "refunded", payment_status: "refunded" });
assert.ok((await avail(p1.sku)).o >= 0);
console.log("PASS late payment on sold-out stock auto-refunded, no negative stock");

// 5. Server decides the price: a client cannot send its own total (schema strips unknown keys) and tiers apply per qty.
const forged = checkoutInput.parse({ ...base, email: "x@example.com", lines: [{ productId: p2.id, qty: 1 }], total: 1, unitCents: 1 });
assert.ok(!("total" in forged));
await setStock(p2.sku, 500);
const big = (await createPendingOrder(checkoutInput.parse({ ...base, email: "y@example.com", lines: [{ productId: p2.id, qty: 40 }] }), null)).order;
assert.ok(big.totalCents > 100 && big.lines[0].unitCents > 0);
console.log(`PASS server-side pricing (40 packs = ${big.totalCents} cents incl. tax)`);

// 6. Multi-line order is all-or-nothing.
await setStock(p1.sku, 5);
await setStock(p2.sku, 0);
await assert.rejects(
  createPendingOrder(checkoutInput.parse({ ...base, email: "z@example.com", lines: [{ productId: p1.id, qty: 2 }, { productId: p2.id, qty: 1 }] }), null),
);
assert.equal((await avail(p1.sku)).r, 0);
console.log("PASS multi-line order is atomic (no partial reservation)");

// 7. Partial refund + restock bookkeeping.
await setStock(p1.sku, 10);
const o7 = (await createPendingOrder(input(7, p1.id, 2), null)).order;
await markOrderPaid(o7.id, o7.totalCents, "pi_7");
await refundOrder(o7.id, 100, "test", null);
await refundOrder(o7.id, null, "test", null, true);
assert.equal((await avail(p1.sku)).o, 10);
await cancelOrder(o7.id, "noop");
console.log("PASS partial then full refund with restock");

await adjustStock(p1.sku, 5, "receipt", null, "test");
console.log("\nAll stock/order tests passed");
process.exit(0);
