import Link from "next/link";
import { DataTable, PageHead } from "@/components/admin/kit";
import { cents, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, screenPrefs, type SP } from "@/lib/server/kit";

interface Row { email: string; name: string; company: string; orders: number; spent: number; aov: number; last: Date; state: string; first: Date }
export default async function Customers({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("customers");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["name", "orders", "spent", "aov", "last"], sort: "last", user, screen: "customers" });
  const db = await getDb();
  const p: unknown[] = [];
  let having = "";
  if (lp.q) { p.push(likeOf(lp.q)); having = `having max(email) ilike $1 or max(customer->>'lastName') ilike $1 or max(customer->>'firstName') ilike $1 or max(customer->>'company') ilike $1`; }
  const base = `select lower(email) as email, max(customer->>'firstName') || ' ' || max(customer->>'lastName') as name, coalesce(max(customer->>'company'),'') as company, count(*)::int as orders,
      coalesce(sum(total_cents - refunded_cents) filter (where payment_status in ('paid','partially_refunded')),0)::int as spent,
      coalesce(avg(total_cents) filter (where payment_status in ('paid','partially_refunded')),0)::int as aov, max(created_at) as last, min(created_at) as first, coalesce(max(shipping_address->>'state'),'') as state
    from orders where trashed_at is null group by lower(email) ${having}`;
  const order = { name: "name", orders: "orders", spent: "spent", aov: "aov", last: "last" }[lp.sort];
  const n = (await db.query<{ n: number }>(`select count(*)::int as n from (${base}) c`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select * from (${base}) c order by ${order} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  return (
    <div>
      <PageHead title="Customers" />
      <p className="mb-3 text-sm text-ink-600">Customers are built from orders: this store has no customer accounts, so each unique email is one customer (guest checkout).</p>
      <DataTable<Row> base="/admin/customers" lp={lp} rows={rows} total={n} rowId={(r) => r.email} screen="customers" hidden={screenPrefs(user, "customers").hidden} searchPlaceholder="Search customers"
        cols={[
          { key: "name", label: "Customer", sort: "name", fixed: true, render: (r) => <div><Link className="font-semibold text-navy-900 hover:underline" href={`/admin/customers/${encodeURIComponent(r.email)}`}>{r.name.trim() || r.email}</Link><div className="text-xs text-ink-600">{r.email}</div></div> },
          { key: "company", label: "Company", render: (r) => r.company },
          { key: "orders", label: "Orders", sort: "orders", render: (r) => r.orders },
          { key: "spent", label: "Total spend", sort: "spent", className: "tabular-nums", render: (r) => cents(r.spent) },
          { key: "aov", label: "AOV", sort: "aov", className: "tabular-nums", render: (r) => cents(r.aov) },
          { key: "state", label: "State", render: (r) => r.state },
          { key: "last", label: "Last order", sort: "last", render: (r) => when(r.last) },
        ]} />
    </div>
  );
}
