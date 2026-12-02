import Link from "next/link";
import { H1, Panel, Stat, Table, cents, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireStaff("dashboard");
  const raw = Number((await searchParams).days);
  const days = [7, 30, 90].includes(raw) ? raw : 30;
  const db = await getDb();
  const since = new Date(Date.now() - days * 86_400_000);
  const one = async <T,>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];

  const k = await one<{ revenue: number; orders: number; refunds: number }>(
    `select coalesce(sum(total_cents - refunded_cents),0)::int as revenue, count(*)::int as orders, coalesce(sum(refunded_cents),0)::int as refunds
       from orders where paid_at >= $1 and payment_status in ('paid','partially_refunded','refunded')`,
    [since],
  );
  const newCust = await one<{ n: number }>("select count(*)::int as n from users where role = 'customer' and created_at >= $1", [since]);
  const q = await one<{ fulfil: number; review: number; failed: number; msgs: number }>(
    `select (select count(*) from orders where status in ('paid','processing'))::int as fulfil,
            (select count(*) from orders where status = 'needs_review')::int as review,
            (select count(*) from orders where status = 'pending_payment' and expires_at < now())::int as failed,
            (select count(*) from contact_messages where status = 'new')::int as msgs`,
  );
  const low = await db.query<{ sku: string; avail: number }>(
    "select sku, on_hand - reserved - safety_stock as avail from inventory where on_hand - reserved - safety_stock <= low_stock_threshold order by avail limit 10",
  );
  const top = await db.query<{ name: string; qty: number; rev: number }>(
    `select l->>'name' as name, sum((l->>'qty')::int)::int as qty, sum((l->>'lineCents')::int)::int as rev
       from orders o, jsonb_array_elements(o.lines) l where o.paid_at >= $1 and o.payment_status in ('paid','partially_refunded') group by 1 order by rev desc limit 5`,
    [since],
  );
  const recent = await db.query<{ number: string; email: string; total_cents: number; status: string; created_at: Date }>(
    "select number, email, total_cents, status, created_at from orders where status <> 'pending_payment' order by created_at desc limit 8",
  );
  const aov = k.orders ? Math.round((k.revenue + k.refunds) / k.orders) : 0;

  return (
    <div>
      <div className="flex items-center justify-between">
        <H1>Dashboard</H1>
        <div className="flex gap-2 text-sm">
          {[7, 30, 90].map((d) => (
            <Link key={d} href={`/admin?days=${d}`} className={`rounded-full px-3 py-1 font-semibold ${d === days ? "bg-navy-700 text-white" : "bg-navy-50 text-navy-900"}`}>
              {d} days
            </Link>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Net revenue (website)" value={cents(k.revenue)} />
        <Stat label="Orders" value={k.orders} />
        <Stat label="Average order value" value={cents(aov)} />
        <Stat label="Refunds" value={cents(k.refunds)} />
        <Stat label="New accounts" value={newCust.n} />
      </div>
      <h2 className="text-h4 mt-8 mb-3">Needs attention</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/admin/orders?status=paid">
          <Stat label="Orders to fulfil" value={q.fulfil} tone={q.fulfil ? "warn" : undefined} />
        </Link>
        <Link href="/admin/orders?status=needs_review">
          <Stat label="Orders under review" value={q.review} tone={q.review ? "warn" : undefined} />
        </Link>
        <Stat label="Expired unpaid checkouts" value={q.failed} />
        <Link href="/admin/messages">
          <Stat label="New messages" value={q.msgs} tone={q.msgs ? "warn" : undefined} />
        </Link>
      </div>
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Panel title="Low stock">
          {low.rows.length === 0 ? (
            <p className="text-sm text-ink-600">Nothing low.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {low.rows.map((r) => (
                <li key={r.sku} className="flex justify-between">
                  <Link href="/admin/inventory" className="hover:underline">
                    {r.sku}
                  </Link>
                  <span className={r.avail <= 0 ? "font-bold text-danger" : "tabular-nums"}>{r.avail} available</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={`Top products (${days} days)`}>
          {top.rows.length === 0 ? (
            <p className="text-sm text-ink-600">No sales yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {top.rows.map((r) => (
                <li key={r.name} className="flex justify-between">
                  <span>
                    {r.name} <span className="text-ink-600">×{r.qty}</span>
                  </span>
                  <span className="tabular-nums">{cents(r.rev)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <h2 className="text-h4 mt-8 mb-3">Recent orders</h2>
      <Table head={["Order", "Customer", "Total", "Status", "Placed"]}>
        {recent.rows.map((o) => (
          <tr key={o.number}>
            <td>
              <Link className="font-semibold text-navy-700 hover:underline" href={`/admin/orders/${o.number}`}>
                {o.number}
              </Link>
            </td>
            <td>{o.email}</td>
            <td className="tabular-nums">{cents(o.total_cents)}</td>
            <td>{o.status}</td>
            <td>{when(o.created_at)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
