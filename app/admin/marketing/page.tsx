import Link from "next/link";
import { Card, PageHead } from "@/components/admin/kit";
import { cents } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

export default async function Marketing() {
  await requireStaff("promos");
  const db = await getDb();
  const top = (await db.query<{ code: string; uses: number; discount: number; revenue: number }>(
    `select promo_code as code, count(*)::int uses, coalesce(sum(discount_cents),0)::int discount, coalesce(sum(total_cents),0)::int revenue from orders
      where promo_code is not null and payment_status in ('paid','partially_refunded') group by 1 order by 2 desc limit 10`)).rows;
  const s = (await db.query<{ coupons: number; active: number; subs: number; spend: number }>(
    `select (select count(*) from promo_codes where trashed_at is null)::int coupons, (select count(*) from promo_codes where trashed_at is null and active and (ends_at is null or ends_at > now()))::int active,
            (select count(*) from subscribers where status='subscribed')::int subs, (select coalesce(sum(discount_cents),0) from orders where payment_status in ('paid','partially_refunded'))::int spend`)).rows[0];
  return (
    <div>
      <PageHead title="Marketing" />
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        {[["Coupons", s.coupons], ["Active coupons", s.active], ["Newsletter subscribers", s.subs], ["Discounts given", cents(s.spend)]].map(([l, v]) => <Card key={String(l)}><p className="text-sm text-ink-600">{l}</p><p className="text-2xl font-bold">{v}</p></Card>)}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Top coupons">
          <table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Code</th><th>Orders</th><th>Discount</th><th>Revenue</th></tr></thead>
            <tbody>{top.length === 0 && <tr><td colSpan={4} className="py-4 text-ink-600">No coupon orders yet.</td></tr>}{top.map((t) => <tr key={t.code} className="border-b border-line"><td className="py-1.5 font-mono">{t.code}</td><td>{t.uses}</td><td>{cents(t.discount)}</td><td>{cents(t.revenue)}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Quick links"><ul className="space-y-2 text-sm text-navy-700"><li><Link className="hover:underline" href="/admin/coupons/new">Create a coupon</Link></li><li><Link className="hover:underline" href="/admin/subscribers">Newsletter subscribers &amp; campaigns</Link></li><li><Link className="hover:underline" href="/admin/seo">SEO &amp; sitemaps</Link></li><li><Link className="hover:underline" href="/admin/integrations">Pixels &amp; analytics</Link></li><li><Link className="hover:underline" href="/admin/reports/coupons">Coupon report</Link></li></ul></Card>
      </div>
    </div>
  );
}
