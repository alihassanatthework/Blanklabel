import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

export async function GET(req: Request) {
  await requireStaff("tools");
  const id = Number(new URL(req.url).searchParams.get("id"));
  const db = await getDb();
  const r = (await db.query<{ email: string }>("select email from privacy_requests where id = $1 and kind = 'export'", [id])).rows[0];
  if (!r) return new Response("Not found", { status: 404 });
  const e = r.email.toLowerCase();
  const out = {
    email: e, generated_at: new Date().toISOString(),
    orders: (await db.query("select number, status, payment_status, customer, shipping_address, billing, lines, total_cents, created_at from orders where lower(email) = $1", [e])).rows,
    messages: (await db.query("select name, phone, topic, message, created_at from contact_messages where lower(email) = $1", [e])).rows,
    comments: (await db.query("select author, content, status, created_at from comments where lower(email) = $1", [e])).rows,
    subscriptions: (await db.query("select email, status, source, created_at from subscribers where lower(email) = $1", [e])).rows,
    form_entries: (await db.query("select data, created_at from form_submissions where data::text ilike $1", [`%${e}%`])).rows,
  };
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="personal-data-${id}.json"` } });
}
