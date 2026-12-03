import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHead, StatusBadge } from "@/components/admin/kit";
import { cents, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { mapOrder } from "@/lib/server/orders";

export default async function Customer({ params }: { params: Promise<{ email: string }> }) {
  await requireStaff("customers");
  const email = decodeURIComponent((await params).email).toLowerCase();
  const db = await getDb();
  const orders = (await db.query<Parameters<typeof mapOrder>[0]>("select * from orders where lower(email) = $1 and trashed_at is null order by created_at desc", [email])).rows.map(mapOrder);
  if (!orders.length) notFound();
  const paid = orders.filter((o) => o.paymentStatus === "paid" || o.paymentStatus === "partially_refunded");
  const spent = paid.reduce((s, o) => s + o.totalCents - o.refundedCents, 0);
  const top = new Map<string, number>();
  for (const o of paid) for (const l of o.lines) top.set(l.name, (top.get(l.name) ?? 0) + l.qty);
  const c = orders[0];
  return (
    <div>
      <PageHead title={`${c.customer.firstName} ${c.customer.lastName}`.trim() || email}><Link href="/admin/customers" className="text-sm text-navy-700 hover:underline">← Customers</Link></PageHead>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Orders">
          <table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Order</th><th>Date</th><th>Status</th><th className="text-right">Total</th></tr></thead>
            <tbody>{orders.map((o) => <tr key={o.id} className="border-b border-line"><td className="py-1.5"><Link className="font-semibold text-navy-700 hover:underline" href={`/admin/orders/${o.number}`}>#{o.number}</Link></td><td>{when(o.createdAt)}</td><td><StatusBadge status={o.status} /></td><td className="text-right tabular-nums">{cents(o.totalCents)}</td></tr>)}</tbody></table>
        </Card>
        <div className="space-y-5">
          <Card title="Details">
            <p className="text-sm"><a className="text-navy-700 hover:underline" href={`mailto:${email}`}>{email}</a><br />{c.customer.phone}{c.customer.company ? <><br />{c.customer.company}</> : null}<br />{c.shippingAddress.line1}<br />{c.shippingAddress.city}, {c.shippingAddress.state} {c.shippingAddress.zip}</p>
            <dl className="mt-3 grid grid-cols-2 gap-1 text-sm"><dt>Orders</dt><dd>{orders.length}</dd><dt>Total spend</dt><dd>{cents(spent)}</dd><dt>Avg order</dt><dd>{cents(paid.length ? Math.round(paid.reduce((s, o) => s + o.totalCents, 0) / paid.length) : 0)}</dd><dt>First order</dt><dd>{when(orders[orders.length - 1].createdAt)}</dd><dt>Last order</dt><dd>{when(c.createdAt)}</dd></dl>
          </Card>
          <Card title="Most bought"><ul className="space-y-1 text-sm">{[...top].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, q]) => <li key={n}>{q} × {n}</li>)}</ul></Card>
          <Link href="/admin/orders/new" className="text-sm text-navy-700 hover:underline">Create an order for this customer →</Link>
        </div>
      </div>
    </div>
  );
}
