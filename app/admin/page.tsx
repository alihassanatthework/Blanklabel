import Link from "next/link";
import { Bars } from "@/components/admin/Bars";
import { Card, Field, Notice, PageHead, StatusBadge, btn, btnGhost, input, textarea } from "@/components/admin/kit";
import { cents, when } from "@/components/admin/ui";
import { capsOf, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { runProductSchedule } from "@/lib/server/products";
import { runPostSchedule } from "@/lib/server/posts";
import type { SP } from "@/lib/server/kit";
import { DASH_WIDGETS } from "@/lib/admin/dash-widgets";
import { hasAddon, type Addon } from "@/lib/admin/addons";
import { quickDraft, saveDashboardLayout } from "./dashboard-actions";

const TITLES: Record<string, string> = { glance: "At a glance", store: "Needs attention", sales: "Sales (last 30 days)", orders: "Recent orders", stock: "Low stock", top: "Top products (30 days)", activity: "Activity", draft: "Quick draft", health: "Site health", recent_posts: "Recent posts" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("dashboard");
  const sp = await searchParams;
  const caps = new Set(await capsOf(user.role));
  await Promise.all([runProductSchedule().catch(() => 0), runPostSchedule().catch(() => 0)]);
  const db = await getDb();
  const prefs = (user.prefs?.dashboard ?? {}) as { hidden?: string[]; order?: string[] };
  const hidden = new Set(prefs.hidden ?? []);
  const order = [...(prefs.order ?? []).filter((w) => DASH_WIDGETS.includes(w)), ...DASH_WIDGETS.filter((w) => !(prefs.order ?? []).includes(w))];
  const need: Record<string, string> = { glance: "dashboard", store: "orders", sales: "reports", orders: "orders", stock: "inventory", top: "reports", activity: "security", draft: "posts", health: "tools", recent_posts: "posts" };
  const addon: Record<string, Addon> = { draft: "blog", recent_posts: "blog", health: "tools" };
  const allowed = (w: string) => caps.has(need[w]) && hasAddon(addon[w]);
  const visible = order.filter((w) => !hidden.has(w) && allowed(w));
  const since = new Date(Date.now() - 30 * 86400000);
  const q = async <T,>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
  const data: Record<string, React.ReactNode> = {};
  for (const w of visible) {
    if (w === "glance") {
      const g = (await q<{ products: number; posts: number; pages: number; comments: number; orders: number; subs: number }>(`select (select count(*) from products where status='published')::int products, (select count(*) from posts where type='post' and status='published')::int posts, (select count(*) from posts where type='page' and status='published')::int pages, (select count(*) from comments where status='pending')::int comments, (select count(*) from orders where trashed_at is null and payment_status = 'paid')::int orders, (select count(*) from subscribers where status='subscribed')::int subs`))[0];
      data[w] = <ul className="grid grid-cols-2 gap-2 text-sm">{([["Products", g.products, "/admin/products"], ["Posts", g.posts, "/admin/posts", "blog"], ["Pages", g.pages, "/admin/pages", "pages"], ["Paid orders", g.orders, "/admin/orders"], ["Comments awaiting", g.comments, "/admin/comments?status=pending", "comments"], ["Subscribers", g.subs, "/admin/subscribers", "marketing"]] as [string, number, string, Addon?][]).filter((x) => hasAddon(x[3])).map(([l, n, h]) => <li key={l}><Link href={h} className="block rounded-[10px] bg-navy-50 px-3 py-2 text-navy-900 hover:bg-navy-50/60"><b className="block text-xl tabular-nums">{n}</b>{l}</Link></li>)}</ul>;
    }
    if (w === "store") {
      const s = (await q<{ today: number; month: number; process: number; hold: number; review: number; reviews: number; msgs: number }>(`select coalesce(sum(total_cents-refunded_cents) filter (where coalesce(paid_at,created_at) >= date_trunc('day', now())),0)::int today, coalesce(sum(total_cents-refunded_cents) filter (where coalesce(paid_at,created_at) >= $1),0)::int as month,
          (select count(*) from orders where status in ('paid','processing') and trashed_at is null)::int process, (select count(*) from orders where status='on_hold' and trashed_at is null)::int hold, (select count(*) from orders where status='needs_review')::int review, (select count(*) from reviews where status='pending')::int reviews, (select count(*) from contact_messages where status='new')::int msgs
          from orders where payment_status in ('paid','partially_refunded') and trashed_at is null`, [since]))[0];
      data[w] = <div className="space-y-3 text-sm"><ul className="space-y-1">{[["to process", s.process, "/admin/orders?status=processing"], ["on hold", s.hold, "/admin/orders?status=on_hold"], ["need review", s.review, "/admin/orders?status=needs_review"], ["reviews to moderate", s.reviews, "/admin/products/reviews"], ["new messages", s.msgs, "/admin/messages"]].map(([l, n, h]) => <li key={String(l)}><Link className="text-navy-700 hover:underline" href={String(h)}><b>{n}</b> {l}</Link></li>)}</ul></div>;
    }
    if (w === "sales") {
      const rows = await q<{ d: string; n: number }>("select to_char(date_trunc('day', coalesce(paid_at,created_at)), 'MM-DD') d, sum(total_cents-refunded_cents)::int n from orders where payment_status in ('paid','partially_refunded') and trashed_at is null and coalesce(paid_at,created_at) >= $1 group by 1 order by 1", [since]);
      data[w] = <><Bars labels={rows.map((r) => r.d)} values={rows.map((r) => r.n)} money /><p className="mt-2 text-right text-xs"><Link className="text-navy-700 hover:underline" href="/admin/reports/revenue">Full report →</Link></p></>;
    }
    if (w === "orders") {
      const rows = await q<{ number: string; email: string; total_cents: number; status: string; created_at: Date }>("select number, email, total_cents, status, created_at from orders where trashed_at is null and status <> 'pending_payment' order by created_at desc limit 8");
      data[w] = <ul className="divide-y divide-line text-sm">{rows.length === 0 && <li className="py-3 text-ink-600">No orders yet.</li>}{rows.map((o) => <li key={o.number} className="flex items-center justify-between gap-2 py-1.5"><Link className="font-semibold text-navy-700 hover:underline" href={`/admin/orders/${o.number}`}>#{o.number}</Link><span className="truncate text-ink-600">{o.email}</span><StatusBadge status={o.status} /><span className="tabular-nums">{cents(o.total_cents)}</span></li>)}</ul>;
    }
    if (w === "stock") {
      const rows = await q<{ sku: string; avail: number }>("select sku, (on_hand - reserved - safety_stock)::int avail from inventory where on_hand - reserved - safety_stock <= low_stock_threshold order by avail limit 8");
      data[w] = <ul className="space-y-1 text-sm">{rows.length === 0 && <li className="text-ink-600">Nothing is low on stock.</li>}{rows.map((r) => <li key={r.sku} className="flex justify-between"><Link className="text-navy-700 hover:underline" href={`/admin/inventory?q=${r.sku}`}>{r.sku}</Link><span className={r.avail <= 0 ? "font-semibold text-danger" : ""}>{r.avail}</span></li>)}</ul>;
    }
    if (w === "top") {
      const rows = await q<{ name: string; qty: number; rev: number }>("select l->>'name' name, sum((l->>'qty')::int)::int qty, sum((l->>'lineCents')::int)::int rev from orders o, jsonb_array_elements(o.lines) l where o.paid_at >= $1 and o.payment_status in ('paid','partially_refunded') group by 1 order by rev desc limit 5", [since]);
      data[w] = <ul className="space-y-1 text-sm">{rows.length === 0 && <li className="text-ink-600">No sales yet.</li>}{rows.map((r) => <li key={r.name} className="flex justify-between gap-2"><span className="truncate">{r.name}</span><span className="tabular-nums">{r.qty} · {cents(r.rev)}</span></li>)}</ul>;
    }
    if (w === "activity") {
      const rows = await q<{ action: string; entity: string; entity_id: string | null; at: Date; name: string | null }>("select a.action, a.entity, a.entity_id, a.at, u.name from audit_logs a left join users u on u.id = a.user_id order by a.at desc limit 8");
      data[w] = <ul className="space-y-1 text-xs">{rows.map((r, i) => <li key={i}><span className="text-ink-600">{when(r.at)}</span> {r.name ?? "System"}: {r.action}{r.entity_id ? ` (${r.entity_id.slice(0, 12)})` : ""}</li>)}<li className="pt-1"><Link className="text-navy-700 hover:underline" href="/admin/security/audit">All activity →</Link></li></ul>;
    }
    if (w === "draft") data[w] = <form action={quickDraft} className="space-y-2"><Field label="Title"><input name="title" className={input} /></Field><Field label="Content"><textarea name="body" rows={3} className={textarea} /></Field><button className={btn}>Save draft</button></form>;
    if (w === "health") {
      const checks = await q<{ ok: number }>("select 1 as ok");
      const email = !!process.env.RESEND_API_KEY, stripe = !!process.env.STRIPE_SECRET_KEY, cron = !!process.env.CRON_SECRET;
      const items: [boolean, string][] = [[!!checks[0], "Database connected"], [email, "Email provider configured"], [stripe, "Stripe configured"], [cron, "Cron secret set"], [process.env.SITE_ENV === "production", "Production mode (search indexing)"]];
      data[w] = <ul className="space-y-1 text-sm">{items.map(([ok, l]) => <li key={l}><span className={ok ? "text-teal-700" : "text-amber-700"}>{ok ? "✓" : "!"}</span> {l}</li>)}<li className="pt-1"><Link className="text-navy-700 hover:underline" href="/admin/tools/health">Full site health →</Link></li></ul>;
    }
    if (w === "recent_posts") {
      const rows = await q<{ id: number; title: string; status: string; updated_at: Date }>("select id, title, status, updated_at from posts where type = 'post' and status <> 'trash' order by updated_at desc limit 5");
      data[w] = <ul className="space-y-1 text-sm">{rows.length === 0 && <li className="text-ink-600">No posts yet.</li>}{rows.map((r) => <li key={r.id} className="flex justify-between gap-2"><Link className="truncate text-navy-700 hover:underline" href={`/admin/posts/${r.id}`}>{r.title || "(no title)"}</Link><StatusBadge status={r.status} /></li>)}</ul>;
    }
  }
  const kpi = caps.has("orders")
    ? (await q<{ today: number; month: number; process: number; low: number }>(`select coalesce(sum(total_cents-refunded_cents) filter (where coalesce(paid_at,created_at) >= date_trunc('day', now())),0)::int today, coalesce(sum(total_cents-refunded_cents) filter (where coalesce(paid_at,created_at) >= $1),0)::int as month,
        (select count(*) from orders where status in ('paid','processing') and trashed_at is null)::int process, (select count(*) from inventory where on_hand - reserved - safety_stock <= low_stock_threshold)::int low
        from orders where payment_status in ('paid','partially_refunded') and trashed_at is null`, [since]))[0]
    : null;
  return (
    <div>
      <PageHead title="Dashboard">
        <details className="relative"><summary className={`${btnGhost} inline-flex cursor-pointer list-none items-center`}>Screen options</summary>
          <form action={saveDashboardLayout} className="absolute right-0 z-20 mt-1 w-72 space-y-1 rounded-[12px] border border-line bg-white p-4 text-sm shadow-lg">
            <p className="font-semibold text-navy-900">Show widgets · position</p>
            {order.filter(allowed).map((w, i) => <label key={w} className="flex items-center gap-2"><input type="checkbox" name="order" value={w} defaultChecked={!hidden.has(w)} /><span className="flex-1">{TITLES[w]}</span><input type="number" name={`pos_${w}`} defaultValue={(i + 1) * 10} className="h-7 w-14 rounded border border-line px-1" aria-label={`Position of ${TITLES[w]}`} /></label>)}
            <button className={`${btn} mt-2`}>Apply</button></form></details>
      </PageHead>
      <Notice sp={sp} />
      {kpi && (
        <ul className="mb-5 grid grid-cols-2 gap-4 xl:grid-cols-4">
          {([["Sales today", cents(kpi.today), "/admin/reports/revenue"], ["Sales, last 30 days", cents(kpi.month), "/admin/reports/revenue"], ["Orders to ship", kpi.process, "/admin/orders?status=processing"], ["Low-stock items", kpi.low, "/admin/inventory"]] as const).map(([label, value, href]) => (
            <li key={label}>
              <Link href={href} className="block rounded-[14px] border border-line border-t-4 border-t-logo-blue bg-white p-4 hover:shadow-md">
                <span className="block text-sm text-ink-600">{label}</span>
                <span className="mt-1 block text-2xl font-bold text-navy-900 tabular-nums">{value}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((w) => <Card key={w} title={TITLES[w]} className={w === "sales" || w === "orders" ? "xl:col-span-2" : ""}>{data[w]}</Card>)}</div>
    </div>
  );
}
