import Link from "next/link";
import { H1, Table, btnGhost, cents, field, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

const STATUSES = ["pending_payment", "paid", "processing", "shipped", "delivered", "cancelled", "refunded", "needs_review"];

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireStaff("orders");
  const { status, q } = await searchParams;
  const db = await getDb();
  const { rows } = await db.query<{ number: string; email: string; total_cents: number; status: string; payment_status: string; created_at: Date; lines: unknown[] }>(
    `select number, email, total_cents, status, payment_status, created_at, lines from orders
      where ($1::text is null or status = $1) and ($2::text is null or number ilike $2 or email ilike $2 or customer->>'lastName' ilike $2)
      order by created_at desc limit 200`,
    [STATUSES.includes(status ?? "") ? status : null, q ? `%${q.replace(/[%_]/g, "")}%` : null],
  );
  return (
    <div>
      <H1>Orders</H1>
      <form className="mb-4 flex flex-wrap gap-2">
        <select name="status" defaultValue={status ?? ""} className={field}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input name="q" defaultValue={q} placeholder="Order, email or surname" className={field} />
        <button className={btnGhost}>Filter</button>
      </form>
      <Table head={["Order", "Customer", "Items", "Total", "Status", "Payment", "Placed"]}>
        {rows.map((o) => (
          <tr key={o.number}>
            <td>
              <Link className="font-semibold text-navy-700 hover:underline" href={`/admin/orders/${o.number}`}>
                {o.number}
              </Link>
            </td>
            <td>{o.email}</td>
            <td>{o.lines.length}</td>
            <td className="tabular-nums">{cents(o.total_cents)}</td>
            <td>{o.status}</td>
            <td>{o.payment_status}</td>
            <td>{when(o.created_at)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
