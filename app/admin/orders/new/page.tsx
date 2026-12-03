import { Card, Field, Notice, PageHead, btn, input, textarea } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { createOrder } from "../actions";

export default async function NewOrder({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("orders");
  const sp = await searchParams;
  const { rows } = await (await getDb()).query<{ sku: string; name: string }>("select data->>'sku' as sku, data->>'name' as name from products where trashed_at is null order by 1");
  return (
    <div>
      <PageHead title="Add order" />
      <Notice sp={sp} />
      <form action={createOrder} className="grid max-w-4xl gap-5">
        <Card title="Customer">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First name"><input name="firstName" className={input} required /></Field>
            <Field label="Last name"><input name="lastName" className={input} required /></Field>
            <Field label="Company"><input name="company" className={input} /></Field>
            <Field label="Phone"><input name="phone" className={input} /></Field>
            <Field label="Email" className="sm:col-span-2"><input name="email" type="email" className={input} required /></Field>
            <Field label="Address" className="sm:col-span-2"><input name="line1" className={input} required /></Field>
            <Field label="City"><input name="city" className={input} required /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label="State"><input name="state" className={input} required /></Field><Field label="ZIP"><input name="zip" className={input} required /></Field></div>
          </div>
        </Card>
        <Card title="Products">
          <datalist id="skus">{rows.map((r) => <option key={r.sku} value={r.sku}>{r.name}</option>)}</datalist>
          <div className="space-y-2">{Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="grid grid-cols-[1fr_6rem_8rem] gap-2"><input name={`sku${i}`} list="skus" placeholder="SKU" className={input} aria-label="SKU" /><input name={`qty${i}`} type="number" min={1} placeholder="Qty" className={input} aria-label="Quantity" /><input name={`price${i}`} placeholder="Unit $ (optional)" className={input} aria-label="Unit price override" /></div>))}</div>
          <p className="mt-2 text-xs text-ink-600">The unit price defaults to the product&apos;s first option price.</p>
        </Card>
        <Card title="Totals & payment">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Shipping ($)"><input name="shipping" defaultValue="0" className={input} /></Field>
            <Field label="Tax ($)"><input name="tax" defaultValue="0" className={input} /></Field>
            <Field label="Discount ($)"><input name="discount" defaultValue="0" className={input} /></Field>
            <Field label="Fee label"><input name="fee_l" className={input} /></Field>
            <Field label="Fee ($)"><input name="fee_c" className={input} /></Field>
            <Field label="Payment method"><select name="payment" className={input}><option value="manual">Manual</option><option value="invoice">Invoice / net terms</option><option value="check">Check</option><option value="bank_transfer">Bank transfer</option><option value="phone">Phone / card by phone</option></select></Field>
            <Field label="Delivery"><select name="delivery" className={input}><option value="ground">Ground</option><option value="expedited">Expedited</option></select></Field>
          </div>
          <Field label="Customer note" className="mt-3"><textarea name="customerNote" rows={2} className={textarea} /></Field>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="paid" /> Payment already received (mark paid, take stock, set to Processing)</label>
          <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name="invoice" defaultChecked /> Email the invoice to the customer (when not already paid)</label>
        </Card>
        <div><button className={btn}>Create order</button></div>
      </form>
    </div>
  );
}
