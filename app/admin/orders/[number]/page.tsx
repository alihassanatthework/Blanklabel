import { notFound } from "next/navigation";
import { H1, Panel, Table, btn, btnGhost, cents, field, when } from "@/components/admin/ui";
import { canAccess, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { mapOrder } from "@/lib/server/orders";
import { cancelUnpaid, refundAction, setOrderStatus, shipOrder } from "../../actions";

export default async function OrderDetail({ params }: { params: Promise<{ number: string }> }) {
  const user = await requireStaff("orders");
  const { number } = await params;
  const db = await getDb();
  const { rows } = await db.query<Parameters<typeof mapOrder>[0]>("select * from orders where number = $1", [number]);
  if (!rows[0]) notFound();
  const o = mapOrder(rows[0]);
  const paid = o.paymentStatus === "paid" || o.paymentStatus === "partially_refunded";
  const a = o.shippingAddress;
  return (
    <div>
      <H1>Order {o.number}</H1>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Table head={["Item", "SKU", "Qty", "Unit", "Line"]}>
            {o.lines.map((l) => (
              <tr key={l.sku}>
                <td>{l.name}</td>
                <td>{l.sku}</td>
                <td>{l.qty}</td>
                <td className="tabular-nums">{cents(l.unitCents)}</td>
                <td className="tabular-nums">{cents(l.lineCents)}</td>
              </tr>
            ))}
          </Table>
          <Panel title="Totals">
            <dl className="grid max-w-xs grid-cols-2 gap-1 text-sm tabular-nums">
              <dt>Subtotal</dt>
              <dd className="text-right">{cents(o.subtotalCents)}</dd>
              <dt>Discount{o.promoCode ? ` (${o.promoCode})` : ""}</dt>
              <dd className="text-right">-{cents(o.discountCents)}</dd>
              <dt>Shipping ({o.delivery})</dt>
              <dd className="text-right">{cents(o.shippingCents)}</dd>
              <dt>Tax</dt>
              <dd className="text-right">{cents(o.taxCents)}</dd>
              <dt className="font-bold">Total</dt>
              <dd className="text-right font-bold">{cents(o.totalCents)}</dd>
              <dt>Refunded</dt>
              <dd className="text-right">{cents(o.refundedCents)}</dd>
            </dl>
          </Panel>
          <Panel title="Timeline">
            <ul className="space-y-1 text-sm">
              {[...o.timeline].reverse().map((t, i) => (
                <li key={i}>
                  <span className="text-ink-600">{when(t.at)}</span> - {t.event}
                  {t.by ? ` (${t.by})` : ""}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Status">
            <p className="text-sm">
              Order: <b>{o.status}</b>
              <br />
              Payment: <b>{o.paymentStatus}</b> {o.paymentProvider ? `(${o.paymentProvider} ${o.paymentRef})` : ""}
            </p>
            {o.status === "pending_payment" && (
              <form action={cancelUnpaid} className="mt-3">
                <input type="hidden" name="number" value={o.number} />
                <button className={btnGhost}>Cancel &amp; release stock</button>
              </form>
            )}
            {paid && (o.status === "paid" || o.status === "processing") && (
              <form action={setOrderStatus} className="mt-3 flex gap-2">
                <input type="hidden" name="number" value={o.number} />
                <input type="hidden" name="status" value="processing" />
                <button className={btnGhost}>Mark processing</button>
              </form>
            )}
          </Panel>
          <Panel title="Customer & address">
            <p className="text-sm">
              {a.name}
              <br />
              {o.customer.company && (
                <>
                  {o.customer.company}
                  <br />
                </>
              )}
              {a.line1}
              <br />
              {a.city}, {a.state} {a.zip}
              <br />
              {o.email} {o.customer.phone}
            </p>
          </Panel>
          {paid && (
            <Panel title="Ship">
              {o.tracking.map((t) => (
                <p key={t.number} className="mb-2 text-sm">
                  {t.carrier}: {t.number}
                </p>
              ))}
              <form action={shipOrder} className="space-y-2">
                <input type="hidden" name="number" value={o.number} />
                <input name="carrier" placeholder="Carrier (UPS, USPS...)" required className={`${field} w-full`} />
                <input name="tracking" placeholder="Tracking number" required className={`${field} w-full`} />
                <button className={btn}>Mark shipped &amp; email customer</button>
              </form>
            </Panel>
          )}
          {paid && canAccess(user.role, "refunds") && (
            <Panel title="Refund (through original payment)">
              <form action={refundAction} className="space-y-2">
                <input type="hidden" name="number" value={o.number} />
                <input name="amount" placeholder={`Amount in $ (blank = remaining ${cents(o.totalCents - o.refundedCents)})`} className={`${field} w-full`} />
                <input name="reason" placeholder="Reason" required className={`${field} w-full`} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="restock" /> Return items to stock (full refund only)
                </label>
                <button className={btn}>Issue refund</button>
              </form>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
