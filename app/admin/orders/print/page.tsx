import { notFound } from "next/navigation";
import { cents } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { one, type SP } from "@/lib/server/kit";
import { ensureInvoiceNo, getOrder } from "@/lib/server/order-admin";

export const metadata = { title: "Print" };
export default async function Print({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("orders");
  const sp = await searchParams;
  const type = one(sp.type) === "slip" ? "slip" : one(sp.type) === "credit" ? "credit" : "invoice";
  const ids = one(sp.ids).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100);
  const db = await getDb();
  const out = [];
  for (const n of ids) {
    const o = await getOrder(db, n);
    if (!o) continue;
    const inv = type === "invoice" ? await ensureInvoiceNo(o.id) : null;
    const credits = type === "credit" ? (await db.query<{ credit_no: number; amount_cents: number; reason: string; created_at: Date }>("select credit_no, amount_cents, reason, created_at from refunds where order_id = $1 order by id", [o.id])).rows : [];
    const f = ((await db.query<{ fees: { label: string; cents: number }[]; billing: { line1?: string; city?: string; state?: string; zip?: string } }>("select fees, billing from orders where id = $1", [o.id])).rows[0]);
    out.push({ o, inv, credits, fees: f.fees ?? [] });
  }
  if (!out.length) notFound();
  return (
    <div className="mx-auto max-w-3xl bg-white p-6 text-sm print:p-0">
      <p className="mb-4 text-ink-600 print:hidden">Press Ctrl+P to print or save as PDF.</p>
      {out.map(({ o, inv, credits, fees }) => (
        <section key={o.id} className="mb-10 break-after-page">
          <header className="flex items-start justify-between border-b pb-3">
            <div><h1 className="text-xl font-bold">{type === "slip" ? "Packing slip" : type === "credit" ? "Credit note" : "Invoice"}</h1>
              <p>BlankLabels.com<br />3700 Rose Lake Drive, Charlotte, NC 28217</p></div>
            <div className="text-right"><p>Order <b>#{o.number}</b></p>{inv && <p>Invoice no. <b>INV-{inv}</b></p>}<p>{new Date(o.createdAt).toLocaleDateString("en-US")}</p></div>
          </header>
          <div className="my-4 grid grid-cols-2 gap-4">
            <div><b>{type === "slip" ? "Ship to" : "Bill to"}</b><p>{o.shippingAddress.name}{o.customer.company ? <><br />{o.customer.company}</> : null}<br />{o.shippingAddress.line1}<br />{o.shippingAddress.city}, {o.shippingAddress.state} {o.shippingAddress.zip}<br />{o.email}</p></div>
            <div><b>Delivery</b><p>{o.delivery}{o.tracking.length ? <><br />{o.tracking.map((t) => `${t.carrier} ${t.number}`).join(", ")}</> : null}</p></div>
          </div>
          {type === "credit" ? (
            <table className="w-full border-collapse"><thead><tr className="border-b text-left"><th>Credit no.</th><th>Date</th><th>Reason</th><th className="text-right">Amount</th></tr></thead>
              <tbody>{credits.map((c) => <tr key={c.credit_no} className="border-b"><td>CN-{c.credit_no}</td><td>{new Date(c.created_at).toLocaleDateString("en-US")}</td><td>{c.reason}</td><td className="text-right">{cents(c.amount_cents)}</td></tr>)}</tbody></table>
          ) : (
            <table className="w-full border-collapse"><thead><tr className="border-b text-left"><th>SKU</th><th>Item</th><th>Qty</th>{type === "invoice" && <><th className="text-right">Unit</th><th className="text-right">Total</th></>}</tr></thead>
              <tbody>{o.lines.map((l, i) => <tr key={i} className="border-b"><td>{l.sku}</td><td>{l.name}{l.optionLabel ? ` (${l.optionLabel})` : ""}</td><td>{l.qty}</td>{type === "invoice" && <><td className="text-right">{cents(l.unitCents)}</td><td className="text-right">{cents(l.lineCents)}</td></>}</tr>)}</tbody></table>
          )}
          {type === "invoice" && (
            <dl className="ml-auto mt-4 grid w-64 grid-cols-2 gap-1 tabular-nums"><dt>Subtotal</dt><dd className="text-right">{cents(o.subtotalCents)}</dd>
              {o.discountCents > 0 && <><dt>Discount</dt><dd className="text-right">-{cents(o.discountCents)}</dd></>}
              {fees.map((f, i) => <><dt key={`l${i}`}>{f.label}</dt><dd key={`c${i}`} className="text-right">{cents(f.cents)}</dd></>)}
              <dt>Shipping</dt><dd className="text-right">{cents(o.shippingCents)}</dd><dt>Tax</dt><dd className="text-right">{cents(o.taxCents)}</dd>
              <dt className="font-bold">Total</dt><dd className="text-right font-bold">{cents(o.totalCents)}</dd>
              {o.refundedCents > 0 && <><dt>Refunded</dt><dd className="text-right">-{cents(o.refundedCents)}</dd></>}</dl>
          )}
        </section>
      ))}
    </div>
  );
}
