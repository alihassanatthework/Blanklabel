import { H1, Panel, Table, btn, btnGhost, field, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { adjustInventory, saveInventoryRules } from "../actions";

export default async function Inventory() {
  await requireStaff("inventory");
  const db = await getDb();
  const { rows } = await db.query<{ sku: string; name: string; on_hand: number; reserved: number; safety_stock: number; low_stock_threshold: number }>(
    "select i.sku, p.data->>'shortName' as name, i.on_hand, i.reserved, i.safety_stock, i.low_stock_threshold from inventory i join products p on p.sku = i.sku order by (i.on_hand - i.reserved - i.safety_stock), i.sku",
  );
  const mv = await db.query<{ sku: string; qty: number; type: string; note: string | null; created_at: Date; email: string | null }>(
    "select m.sku, m.qty, m.type, m.note, m.created_at, u.email from inventory_movements m left join users u on u.id = m.user_id order by m.id desc limit 25",
  );
  return (
    <div>
      <H1>Inventory</H1>
      <p className="mb-4 max-w-3xl text-sm text-ink-600">
        Available = on hand − reserved (unpaid checkouts) − safety buffer. Every change is recorded in the ledger below.
      </p>
      <Table head={["SKU", "Product", "On hand", "Reserved", "Available", "Safety / alert at", "Adjust stock"]}>
        {rows.map((r) => {
          const avail = r.on_hand - r.reserved - r.safety_stock;
          return (
            <tr key={r.sku}>
              <td className="font-mono text-xs">{r.sku}</td>
              <td>{r.name}</td>
              <td className="tabular-nums">{r.on_hand}</td>
              <td className="tabular-nums">{r.reserved}</td>
              <td className={`font-bold tabular-nums ${avail <= 0 ? "text-danger" : avail <= r.low_stock_threshold ? "text-action-600" : ""}`}>{avail}</td>
              <td>
                <form action={saveInventoryRules} className="flex gap-1">
                  <input type="hidden" name="sku" value={r.sku} />
                  <input name="safety" defaultValue={r.safety_stock} className={`${field} w-16`} aria-label="Safety stock" />
                  <input name="low" defaultValue={r.low_stock_threshold} className={`${field} w-16`} aria-label="Low stock threshold" />
                  <button className={btnGhost}>Save</button>
                </form>
              </td>
              <td>
                <form action={adjustInventory} className="flex flex-wrap gap-1">
                  <input type="hidden" name="sku" value={r.sku} />
                  <select name="type" className={field}>
                    <option value="receipt">Receipt (+)</option>
                    <option value="adjust">Adjust (±)</option>
                  </select>
                  <input name="delta" type="number" required className={`${field} w-20`} aria-label="Quantity" />
                  <input name="note" placeholder="Reason / PO" className={`${field} w-32`} />
                  <button className={btn}>Apply</button>
                </form>
              </td>
            </tr>
          );
        })}
      </Table>
      <Panel title="Recent movements" className="mt-6">
        <Table head={["When", "SKU", "Qty", "Type", "By", "Note"]}>
          {mv.rows.map((m, i) => (
            <tr key={i}>
              <td>{when(m.created_at)}</td>
              <td className="font-mono text-xs">{m.sku}</td>
              <td className="tabular-nums">{m.qty > 0 ? `+${m.qty}` : m.qty}</td>
              <td>{m.type}</td>
              <td>{m.email ?? "system"}</td>
              <td>{m.note}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
