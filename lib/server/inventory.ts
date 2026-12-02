import "server-only";
import { getDb, type Queryable } from "./db";

export class OutOfStockError extends Error {
  constructor(public sku: string) {
    super(`Out of stock: ${sku}`);
  }
}

/**
 * Atomically reserve stock for an order. The availability test and the increment are ONE statement,
 * so two buyers racing for the last unit can never both succeed: the second UPDATE matches zero rows.
 * Call inside the same transaction that creates the order. SKUs are locked in sorted order (no deadlocks).
 */
export async function reserveStock(t: Queryable, orderId: string, lines: { sku: string; qty: number }[]) {
  for (const l of [...lines].sort((a, b) => a.sku.localeCompare(b.sku))) {
    const r = await t.query(
      `update inventory set reserved = reserved + $2
        where sku = $1 and on_hand - reserved - safety_stock >= $2`,
      [l.sku, l.qty],
    );
    if (r.rowCount === 0) throw new OutOfStockError(l.sku);
    await t.query("insert into stock_reservations(order_id, sku, qty) values($1,$2,$3)", [orderId, l.sku, l.qty]);
  }
}

export async function releaseReservations(t: Queryable, orderId: string) {
  const { rows } = await t.query<{ id: number; sku: string; qty: number }>(
    "select id, sku, qty from stock_reservations where order_id = $1 and status = 'active' order by sku for update",
    [orderId],
  );
  for (const r of rows) {
    await t.query("update inventory set reserved = reserved - $2 where sku = $1", [r.sku, r.qty]);
    await t.query("update stock_reservations set status = 'released' where id = $1", [r.id]);
  }
  return rows.length;
}

export class StockShortageError extends Error {
  constructor(public skus: string[]) {
    super(`Stock no longer available for: ${skus.join(", ")}`);
  }
}

/** Turn an order's reservations into a real sale (on_hand decreases). Handles reservations that already expired. */
export async function commitReservations(t: Queryable, orderId: string) {
  const { rows } = await t.query<{ id: number; sku: string; qty: number; status: string }>(
    "select id, sku, qty, status from stock_reservations where order_id = $1 and status <> 'committed' order by sku for update",
    [orderId],
  );
  const short: string[] = [];
  for (const r of rows) {
    if (r.status === "active") {
      await t.query("update inventory set on_hand = on_hand - $2, reserved = reserved - $2 where sku = $1", [r.sku, r.qty]);
    } else {
      // Reservation expired before the payment arrived: take stock only if it is still free.
      const u = await t.query("update inventory set on_hand = on_hand - $2 where sku = $1 and on_hand - reserved - safety_stock >= $2", [r.sku, r.qty]);
      if (u.rowCount === 0) {
        short.push(r.sku);
        continue;
      }
    }
    await t.query("update stock_reservations set status = 'committed' where id = $1", [r.id]);
    await t.query("insert into inventory_movements(sku, qty, type, ref_type, ref_id) values($1,$2,'sale','order',$3)", [r.sku, -r.qty, orderId]);
  }
  if (short.length) throw new StockShortageError(short);
}

export async function adjustStock(sku: string, delta: number, type: "adjust" | "receipt" | "return", userId: string | null, note?: string) {
  const db = await getDb();
  await db.tx(async (t) => {
    const r = await t.query("update inventory set on_hand = on_hand + $2 where sku = $1 and on_hand + $2 >= reserved", [sku, delta]);
    if (r.rowCount === 0) throw new Error("Cannot reduce stock below the quantity reserved by open orders");
    await t.query("insert into inventory_movements(sku, qty, type, user_id, note) values($1,$2,$3,$4,$5)", [sku, delta, type, userId, note ?? null]);
  });
}

export async function availability(skus: string[]): Promise<Record<string, number>> {
  const db = await getDb();
  const { rows } = await db.query<{ sku: string; available: number }>(
    "select sku, greatest(on_hand - reserved - safety_stock, 0) as available from inventory where sku = any($1::text[])",
    [skus],
  );
  return Object.fromEntries(rows.map((r) => [r.sku, r.available]));
}
