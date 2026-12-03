import Link from "next/link";
import { DataTable, Notice, PageHead, RowActions, StatusBadge, field } from "@/components/admin/kit";
import { cents, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { listParams, one, screenPrefs, type SP } from "@/lib/server/kit";
import { STATUS_LABEL } from "@/lib/server/order-admin";
import { bulkOrders } from "./actions";

interface Row { id: string; number: string; email: string; customer: { firstName: string; lastName: string; company: string }; total_cents: number; status: string; payment_status: string; created_at: Date; lines: { sku: string; name: string; qty: number }[]; payment_method: string | null; manual: boolean; trashed_at: Date | null; shipping_address: { city: string; state: string } }
const TABS = ["pending_payment", "processing", "on_hold", "shipped", "delivered", "cancelled", "refunded", "failed", "needs_review", "draft"];

export default async function Orders({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("orders");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["number", "date", "total", "status"], sort: "date", user, screen: "orders" });
  const from = one(sp.from), to = one(sp.to), pay = one(sp.pay);
  const db = await getDb();
  const counts = Object.fromEntries((await db.query<{ s: string; n: number }>("select case when trashed_at is not null then 'trash' else status end as s, count(*)::int as n from orders group by 1")).rows.map((r) => [r.s, r.n]));
  const all = Object.entries(counts).filter(([s]) => s !== "trash").reduce((a, [, n]) => a + n, 0);
  const where: string[] = [lp.status === "trash" ? "o.trashed_at is not null" : "o.trashed_at is null"];
  const p: unknown[] = [];
  if (lp.status !== "all" && lp.status !== "trash") { p.push(lp.status); where.push(`o.status = $${p.length}`); }
  if (lp.q) { p.push(`%${lp.q.replace(/[%_\\]/g, "")}%`); where.push(`(o.number ilike $${p.length} or o.email ilike $${p.length} or o.customer::text ilike $${p.length} or o.lines::text ilike $${p.length})`); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) { p.push(from); where.push(`o.created_at >= $${p.length}::date`); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) { p.push(to); where.push(`o.created_at < $${p.length}::date + 1`); }
  if (pay) { p.push(pay); where.push(`coalesce(o.payment_method, o.payment_provider, 'card') = $${p.length}`); }
  const order = { number: "o.number", date: "o.created_at", total: "o.total_cents", status: "o.status" }[lp.sort];
  const w = where.join(" and ");
  const n = (await db.query<{ n: number }>(`select count(*)::int as n from orders o where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select o.id, o.number, o.email, o.customer, o.total_cents, o.status, o.payment_status, o.created_at, o.lines, o.payment_method, o.manual, o.trashed_at, o.shipping_address from orders o where ${w} order by ${order} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  const prefs = screenPrefs(user, "orders");
  const trash = lp.status === "trash";
  const ops = trash
    ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }]
    : [...["processing", "on_hold", "shipped", "delivered", "cancelled"].map((s) => ({ value: `status:${s}`, label: `Change status to ${STATUS_LABEL[s]}` })), { value: "print_invoice", label: "Print invoices" }, { value: "print_slip", label: "Print packing slips" }, { value: "trash", label: "Move to Trash" }];
  return (
    <div>
      <PageHead title="Orders" add={{ href: "/admin/orders/new" }} />
      <Notice sp={sp} />
      <DataTable<Row>
        base="/admin/orders" lp={lp} rows={rows} total={n} rowId={(r) => r.number} screen="orders" hidden={prefs.hidden} searchPlaceholder="Search orders, customers, SKUs"
        hiddenParams={{ from, to, pay }}
        tabs={[{ key: "all", label: "All", count: all }, ...TABS.filter((t) => counts[t]).map((t) => ({ key: t, label: STATUS_LABEL[t], count: counts[t] })), ...(counts.trash ? [{ key: "trash", label: "Trash", count: counts.trash }] : [])]}
        filters={<><input type="date" name="from" defaultValue={from} className={field} aria-label="From date" /><input type="date" name="to" defaultValue={to} className={field} aria-label="To date" />
          <select name="pay" defaultValue={pay} className={field} aria-label="Payment method"><option value="">Any payment</option>{["card", "stripe", "mock", "manual", "invoice", "check", "bank_transfer"].map((m) => <option key={m}>{m}</option>)}</select></>}
        bulk={{ action: bulkOrders, ops }}
        cols={[
          { key: "order", label: "Order", sort: "number", fixed: true, render: (r) => (
            <div><Link href={`/admin/orders/${r.number}`} className="font-semibold text-navy-900 hover:underline">#{r.number}</Link> <span className="text-ink-600">{`${r.customer.firstName} ${r.customer.lastName}`.trim()}{r.customer.company ? `, ${r.customer.company}` : ""}</span>
              {r.manual && <span className="ml-1 text-xs text-ink-600">(manual)</span>}
              <RowActions><Link href={`/admin/orders/${r.number}`}>View</Link><Link href={`/admin/orders/print?type=invoice&ids=${r.number}`}>Invoice</Link><Link href={`/admin/orders/print?type=slip&ids=${r.number}`}>Packing slip</Link></RowActions></div>
          ) },
          { key: "date", label: "Date", sort: "date", render: (r) => when(r.created_at) },
          { key: "status", label: "Status", sort: "status", render: (r) => <StatusBadge status={r.status} /> },
          { key: "items", label: "Items", render: (r) => <span title={r.lines.map((l) => `${l.qty}× ${l.name}`).join("\n")}>{r.lines.reduce((s, l) => s + l.qty, 0)}</span> },
          { key: "ship", label: "Ship to", render: (r) => `${r.shipping_address.city ?? ""}${r.shipping_address.state ? `, ${r.shipping_address.state}` : ""}` },
          { key: "pay", label: "Payment", render: (r) => <span className="text-xs">{r.payment_status}{r.payment_method ? ` · ${r.payment_method}` : ""}</span> },
          { key: "total", label: "Total", sort: "total", className: "tabular-nums", render: (r) => cents(r.total_cents) },
        ]}
      />
    </div>
  );
}
