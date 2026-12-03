import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Field, Notice, PageHead, StatusBadge, btn, btnGhost, input, textarea } from "@/components/admin/kit";
import { cents, when } from "@/components/admin/ui";
import { can, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { STATUS_LABEL, TRANSITIONS, getOrder } from "@/lib/server/order-admin";
import { changeStatus, deleteNote, editOrder, invoiceNo, markPaid, noteAction, refundAction, resendEmail, shipAction } from "../actions";

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<SP> }) {
  const user = await requireStaff("orders");
  const { number } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const o = await getOrder(db, number);
  if (!o) notFound();
  const extra = (await db.query<{ fees: { label: string; cents: number }[]; billing: Record<string, string>; manual: boolean; invoice_no: number | null; customer_note: string | null; payment_method: string | null; trashed_at: Date | null }>("select fees, billing, manual, invoice_no, customer_note, payment_method, trashed_at from orders where id = $1", [o.id])).rows[0];
  const notes = (await db.query<{ id: number; note: string; customer_note: boolean; system: boolean; author: string | null; created_at: Date }>("select * from order_notes where order_id = $1 order by created_at desc, id desc", [o.id])).rows;
  const refunds = (await db.query<{ amount_cents: number; reason: string; method: string; credit_no: number | null; created_at: Date }>("select amount_cents, reason, method, credit_no, created_at from refunds where order_id = $1 order by id desc", [o.id])).rows;
  const prior = (await db.query<{ n: number; sum: number }>("select count(*)::int as n, coalesce(sum(total_cents),0)::int as sum from orders where lower(email) = lower($1) and payment_status in ('paid','partially_refunded')", [o.email])).rows[0];
  const paid = o.paymentStatus === "paid" || o.paymentStatus === "partially_refunded";
  const a = o.shippingAddress, b = extra.billing ?? {};
  const next = TRANSITIONS[o.status] ?? [];
  const remaining = o.totalCents - o.refundedCents;
  const canRefund = await can(user, "refunds");
  const dol = (c: number) => (c / 100).toFixed(2);
  return (
    <div>
      <PageHead title={`Order #${o.number}`}>
        <Link href="/admin/orders" className={btnGhost}>← All orders</Link>
        <Link href={`/admin/orders/print?type=invoice&ids=${o.number}`} className={btnGhost}>Invoice</Link>
        <Link href={`/admin/orders/print?type=slip&ids=${o.number}`} className={btnGhost}>Packing slip</Link>
        {refunds.length > 0 && <Link href={`/admin/orders/print?type=credit&ids=${o.number}`} className={btnGhost}>Credit note</Link>}
      </PageHead>
      <Notice sp={sp} />
      <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge status={o.status} /> placed {when(o.createdAt)}{extra.manual ? " (manual order)" : ""} · payment {o.paymentStatus}{o.paymentProvider ? ` via ${o.paymentProvider}` : extra.payment_method ? ` via ${extra.payment_method}` : ""} · {prior.n} paid order{prior.n === 1 ? "" : "s"} from this customer ({cents(prior.sum)})
        {extra.invoice_no && <span>· Invoice INV-{extra.invoice_no}</span>}
      </p>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card title="Items">
            <div className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead><tr className="border-b text-ink-600"><th className="py-1">Item</th><th>SKU</th><th>Qty</th><th className="text-right">Unit</th><th className="text-right">Total</th></tr></thead>
              <tbody>{o.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1.5">{l.name}{l.optionLabel ? <span className="text-ink-600"> · {l.optionLabel}</span> : ""}</td><td>{l.sku}</td><td>{l.qty}</td><td className="text-right tabular-nums">{cents(l.unitCents)}</td><td className="text-right tabular-nums">{cents(l.lineCents)}</td></tr>)}</tbody>
            </table></div>
            <dl className="ml-auto mt-3 grid max-w-xs grid-cols-2 gap-1 text-sm tabular-nums">
              <dt>Subtotal</dt><dd className="text-right">{cents(o.subtotalCents)}</dd>
              {o.discountCents > 0 && <><dt>Discount{o.promoCode ? ` (${o.promoCode})` : ""}</dt><dd className="text-right">-{cents(o.discountCents)}</dd></>}
              {(extra.fees ?? []).map((f, i) => <><dt key={`a${i}`}>{f.label}</dt><dd key={`b${i}`} className="text-right">{cents(f.cents)}</dd></>)}
              <dt>Shipping ({o.delivery})</dt><dd className="text-right">{cents(o.shippingCents)}</dd>
              <dt>Tax</dt><dd className="text-right">{cents(o.taxCents)}</dd>
              <dt className="font-bold">Total</dt><dd className="text-right font-bold">{cents(o.totalCents)}</dd>
              {o.refundedCents > 0 && <><dt>Refunded</dt><dd className="text-right text-danger">-{cents(o.refundedCents)}</dd><dt>Net</dt><dd className="text-right">{cents(remaining)}</dd></>}
            </dl>
            {extra.customer_note && <p className="mt-3 rounded bg-navy-50 p-2 text-sm"><b>Customer note:</b> {extra.customer_note}</p>}
          </Card>

          {paid && canRefund && remaining > 0 && (
            <Card title="Refund">
              <form action={refundAction} className="space-y-3">
                <input type="hidden" name="number" value={o.number} />
                <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>
                  {o.lines.map((l, i) => <tr key={i}><td className="py-1">{l.name}</td><td className="text-ink-600">{l.qty} × {cents(l.unitCents)}</td><td className="w-24"><input type="number" name={`q${i}`} min={0} max={l.qty} placeholder="Qty" className={input} aria-label={`Refund qty for ${l.name}`} /></td></tr>)}
                </tbody></table></div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Amount ($)" hint={`Blank = value of selected items. Max ${cents(remaining)}`}><input name="amount" inputMode="decimal" className={input} /></Field>
                  <Field label="Reason"><input name="reason" className={input} /></Field>
                  <Field label="Method"><select name="method" className={input}><option value="gateway">Refund via payment gateway</option><option value="manual">Manual (already refunded elsewhere)</option></select></Field>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="restock" /> Return the refunded items to stock</label>
                <button className={btn}>Issue refund</button>
              </form>
              {refunds.length > 0 && <ul className="mt-4 space-y-1 border-t pt-3 text-sm">{refunds.map((r, i) => <li key={i}>{when(r.created_at)}: <b>{cents(r.amount_cents)}</b> ({r.method}){r.credit_no ? ` · CN-${r.credit_no}` : ""} - {r.reason}</li>)}</ul>}
            </Card>
          )}

          <Card title="Edit order">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-navy-700">Edit customer, addresses{paid ? "" : ", quantities, fees, shipping and tax"}</summary>
              <form action={editOrder} className="mt-3 space-y-3">
                <input type="hidden" name="number" value={o.number} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="First name"><input name="firstName" defaultValue={o.customer.firstName} className={input} /></Field>
                  <Field label="Last name"><input name="lastName" defaultValue={o.customer.lastName} className={input} /></Field>
                  <Field label="Company"><input name="company" defaultValue={o.customer.company} className={input} /></Field>
                  <Field label="Phone"><input name="phone" defaultValue={o.customer.phone} className={input} /></Field>
                  <Field label="Email" className="sm:col-span-2"><input name="email" type="email" defaultValue={o.email} className={input} /></Field>
                  <Field label="Shipping address" className="sm:col-span-2"><input name="line1" defaultValue={a.line1} className={input} /></Field>
                  <Field label="City"><input name="city" defaultValue={a.city} className={input} /></Field>
                  <div className="grid grid-cols-2 gap-2"><Field label="State"><input name="state" defaultValue={a.state} className={input} /></Field><Field label="ZIP"><input name="zip" defaultValue={a.zip} className={input} /></Field></div>
                  <Field label="Billing name"><input name="bName" defaultValue={b.name ?? ""} className={input} /></Field>
                  <Field label="Billing address"><input name="bLine1" defaultValue={b.line1 ?? ""} className={input} /></Field>
                  <Field label="Billing city"><input name="bCity" defaultValue={b.city ?? ""} className={input} /></Field>
                  <div className="grid grid-cols-2 gap-2"><Field label="State"><input name="bState" defaultValue={b.state ?? ""} className={input} /></Field><Field label="ZIP"><input name="bZip" defaultValue={b.zip ?? ""} className={input} /></Field></div>
                </div>
                {!paid && (
                  <div className="space-y-3 border-t pt-3">
                    <p className="text-xs text-ink-600">Set a quantity to 0 to remove a line. Totals are recalculated.</p>
                    {o.lines.map((l, i) => <Field key={i} label={`${l.name} (${cents(l.unitCents)} each)`}><input type="number" min={0} name={`q${i}`} defaultValue={l.qty} className={`${input} w-28`} /></Field>)}
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label="Discount ($)"><input name="discount" defaultValue={dol(o.discountCents)} className={input} /></Field>
                      <Field label="Shipping ($)"><input name="shipping" defaultValue={dol(o.shippingCents)} className={input} /></Field>
                      <Field label="Tax ($)"><input name="tax" defaultValue={dol(o.taxCents)} className={input} /></Field>
                    </div>
                    {[0, 1, 2].map((i) => <div key={i} className="grid grid-cols-[1fr_8rem] gap-2"><input name={`fee_l${i}`} placeholder="Fee label" defaultValue={extra.fees?.[i]?.label ?? ""} className={input} /><input name={`fee_c${i}`} placeholder="$" defaultValue={extra.fees?.[i] ? dol(extra.fees[i].cents) : ""} className={input} /></div>)}
                  </div>
                )}
                <button className={btn}>Save order</button>
              </form>
            </details>
          </Card>

          <Card title="Timeline">
            <ul className="space-y-1 text-sm">{[...o.timeline].reverse().map((t, i) => <li key={i}><span className="text-ink-600">{when(t.at)}</span> - {t.event}{t.by ? ` (${t.by})` : ""}</li>)}</ul>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Status">
            <form action={changeStatus} className="flex gap-2">
              <input type="hidden" name="number" value={o.number} />
              <select name="status" className={input} defaultValue={o.status} aria-label="Order status"><option value={o.status}>{STATUS_LABEL[o.status] ?? o.status}</option>{next.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
              <button className={btn} disabled={!next.length}>Update</button>
            </form>
            {!paid && (extra.manual || o.status === "on_hold" || o.status === "draft") && o.status !== "cancelled" && (
              <form action={markPaid} className="mt-3 flex gap-2"><input type="hidden" name="number" value={o.number} /><input name="ref" placeholder="Payment reference" className={input} /><button className={btnGhost}>Mark paid</button></form>
            )}
          </Card>
          <Card title="Customer">
            <p className="text-sm">{a.name}{o.customer.company ? <><br />{o.customer.company}</> : null}<br />{a.line1}<br />{a.city}, {a.state} {a.zip}<br /><a className="text-navy-700 hover:underline" href={`mailto:${o.email}`}>{o.email}</a> {o.customer.phone}</p>
            <p className="mt-2 text-sm"><Link className="text-navy-700 hover:underline" href={`/admin/customers/${encodeURIComponent(o.email)}`}>View customer →</Link></p>
          </Card>
          {paid && (
            <Card title="Shipping">
              {o.tracking.map((t) => <p key={t.number} className="mb-1 text-sm">{t.carrier}: {t.number}</p>)}
              <form action={shipAction} className="space-y-2"><input type="hidden" name="number" value={o.number} />
                <input name="carrier" placeholder="Carrier (UPS, USPS…)" className={input} /><input name="tracking" placeholder="Tracking number" className={input} />
                <button className={btn}>Mark shipped &amp; email</button></form>
            </Card>
          )}
          <Card title="Order notes">
            <form action={noteAction} className="space-y-2"><input type="hidden" name="number" value={o.number} />
              <textarea name="note" rows={3} className={textarea} placeholder="Add a note" />
              <div className="flex gap-2"><select name="kind" className={input}><option value="private">Private note</option><option value="customer">Note to customer (emails them)</option></select><button className={btn}>Add</button></div></form>
            <ul className="mt-3 space-y-2 text-sm">{notes.map((n) => (
              <li key={n.id} className={`rounded p-2 ${n.customer_note ? "bg-navy-50" : n.system ? "bg-bg text-ink-600" : "bg-amber-50"}`}>{n.note}
                <div className="mt-1 flex items-center justify-between text-xs text-ink-600"><span>{when(n.created_at)}{n.author ? ` · ${n.author}` : ""}{n.customer_note ? " · to customer" : ""}</span>
                  {!n.system && <form action={deleteNote}><input type="hidden" name="number" value={o.number} /><input type="hidden" name="id" value={n.id} /><button className="underline">Delete</button></form>}</div></li>))}</ul>
          </Card>
          <Card title="Actions">
            <form action={resendEmail} className="flex gap-2"><input type="hidden" name="number" value={o.number} />
              <select name="kind" className={input} aria-label="Email"><option value="invoice">Customer invoice</option><option value="processing">Order processing</option><option value="completed">Order complete</option><option value="new_order">New order (admin)</option></select><button className={btnGhost}>Send</button></form>
            {!extra.invoice_no && <form action={invoiceNo} className="mt-2"><input type="hidden" name="number" value={o.number} /><button className={btnGhost}>Assign invoice number</button></form>}
          </Card>
        </div>
      </div>
    </div>
  );
}
