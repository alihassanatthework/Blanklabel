import { requireStaff } from "@/lib/server/auth";
import { toCsv } from "@/lib/server/csv";
import { getDb } from "@/lib/server/db";

export async function GET(_req: Request, ctx: { params: Promise<{ kind: string }> }) {
  await requireStaff("tools");
  const { kind } = await ctx.params;
  const db = await getDb();
  const csv = (name: string, head: string[], rows: unknown[][]) => new Response(toCsv(head, rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}.csv"` } });
  const d = (v: unknown) => (v instanceof Date ? v.toISOString() : v ?? "");
  switch (kind) {
    case "products": { if (true) return Response.redirect(new URL("/admin/products/export", _req.url), 302); }
    case "orders": { const r = (await db.query<Record<string, unknown>>("select number, status, payment_status, email, total_cents, subtotal_cents, shipping_cents, tax_cents, discount_cents, refunded_cents, promo_code, created_at, paid_at from orders where trashed_at is null order by created_at desc")).rows; return csv("orders", ["number", "status", "payment", "email", "total", "subtotal", "shipping", "tax", "discount", "refunded", "coupon", "created", "paid"], r.map((o) => [o.number, o.status, o.payment_status, o.email, Number(o.total_cents) / 100, Number(o.subtotal_cents) / 100, Number(o.shipping_cents) / 100, Number(o.tax_cents) / 100, Number(o.discount_cents) / 100, Number(o.refunded_cents) / 100, o.promo_code, d(o.created_at), d(o.paid_at)])); }
    case "customers": { const r = (await db.query<Record<string, unknown>>("select lower(email) email, max(customer->>'firstName') fn, max(customer->>'lastName') ln, max(customer->>'company') co, count(*)::int orders, sum(total_cents - refunded_cents)::int spent from orders where trashed_at is null and payment_status in ('paid','partially_refunded') group by 1 order by spent desc")).rows; return csv("customers", ["email", "first_name", "last_name", "company", "orders", "total_spend"], r.map((c) => [c.email, c.fn, c.ln, c.co, c.orders, Number(c.spent) / 100])); }
    case "comments": { const r = (await db.query<Record<string, unknown>>("select c.id, p.title, c.author, c.email, c.content, c.status, c.created_at from comments c join posts p on p.id = c.post_id order by c.created_at desc")).rows; return csv("comments", ["id", "post", "author", "email", "content", "status", "created"], r.map((c) => [c.id, c.title, c.author, c.email, c.content, c.status, d(c.created_at)])); }
    case "coupons": { const r = (await db.query<Record<string, unknown>>("select code, type, value, min_spend_cents, usage_limit, used, starts_at, ends_at, active from promo_codes where trashed_at is null order by code")).rows; return csv("coupons", ["code", "type", "value", "min_spend_cents", "usage_limit", "used", "starts", "ends", "active"], r.map((c) => [c.code, c.type, c.value, c.min_spend_cents, c.usage_limit, c.used, d(c.starts_at), d(c.ends_at), c.active])); }
    case "subscribers": { const r = (await db.query<Record<string, unknown>>("select email, status, source, created_at from subscribers order by created_at desc")).rows; return csv("subscribers", ["email", "status", "source", "joined"], r.map((c) => [c.email, c.status, c.source, d(c.created_at)])); }
    case "reviews": { const r = (await db.query<Record<string, unknown>>("select product_id, author, rating, body, status, created_at from reviews order by created_at desc")).rows; return csv("reviews", ["product", "author", "rating", "body", "status", "created"], r.map((c) => [c.product_id, c.author, c.rating, c.body, c.status, d(c.created_at)])); }
    case "audit": { const r = (await db.query<Record<string, unknown>>("select at, action, entity, entity_id, ip from audit_logs order by at desc limit 5000")).rows; return csv("activity", ["at", "action", "entity", "entity_id", "ip"], r.map((c) => [d(c.at), c.action, c.entity, c.entity_id, c.ip])); }
    case "posts": { const r = (await db.query("select type, title, slug, status, excerpt, content, seo, published_at, created_at from posts where status <> 'trash' order by id")).rows; return new Response(JSON.stringify(r, null, 2), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="posts.json"' } }); }
  }
  return new Response("Unknown export", { status: 404 });
}
