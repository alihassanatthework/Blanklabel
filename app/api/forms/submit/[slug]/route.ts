import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { sendStaffNotice } from "@/lib/server/email";
import { dispatch } from "@/lib/server/webhooks";
import { clientIp, fail, rateLimit, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

const BUILTIN: Record<string, { name: string; prefix: string }> = { quote: { name: "Custom quote request", prefix: "QTE" }, sample: { name: "Free sample request", prefix: "SMP" } };

/** POST /api/forms/submit/<slug>: generic form submissions (builder forms, quote and sample requests) and newsletter signups. */
export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const { slug } = await ctx.params;
  const ip = clientIp(req);
  if (!(await rateLimit(`form:${slug}:${ip}`, 8, 3600))) return fail(429, "Too many submissions. Please try again later.");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return fail(400, "Invalid request");
  if (body.website) return NextResponse.json({ ok: true });
  const db = await getDb();

  if (slug === "newsletter") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200) return fail(422, "Enter a valid email address");
    await db.query("insert into subscribers(email, source) values($1,$2) on conflict (email) do update set status = 'subscribed'", [email, String(body.source ?? "site").slice(0, 40)]);
    return NextResponse.json({ ok: true });
  }

  let form = (await db.query<{ id: number; name: string; notify_email: string; success_message: string; active: boolean; fields: { name: string; label: string; required?: boolean; type: string }[] }>("select id, name, notify_email, success_message, active, fields from forms where slug = $1", [slug])).rows[0];
  if (!form && BUILTIN[slug]) {
    form = (await db.query<NonNullable<typeof form>>("insert into forms(name, slug) values($1,$2) on conflict (slug) do update set name = forms.name returning id, name, notify_email, success_message, active, fields", [BUILTIN[slug].name, slug])).rows[0];
  }
  if (!form || !form.active) return fail(404, "Form not found");
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(body).slice(0, 30)) if (k !== "website" && k !== "turnstileToken") data[k.slice(0, 60)] = typeof v === "object" ? JSON.stringify(v).slice(0, 2000) : String(v ?? "").slice(0, 4000);
  for (const f of form.fields ?? []) if (f.required && !String(data[f.name] ?? "").trim()) return fail(422, `${f.label} is required`, { field: f.name });
  const emailField = Object.entries(data).find(([k]) => /email/i.test(k));
  if (emailField && emailField[1] && !/^\S+@\S+\.\S+$/.test(emailField[1])) return fail(422, "Enter a valid email address", { field: emailField[0] });
  const { rows } = await db.query<{ id: number }>("insert into form_submissions(form_id, data, ip) values($1,$2::jsonb,$3) returning id", [form.id, JSON.stringify(data), ip]);
  await sendStaffNotice(`New submission: ${form.name}`, Object.entries(data).map(([k, v]) => `${k}: ${v}`).join("\n"));
  await dispatch("form.submitted", { form: slug, data });
  const reference = BUILTIN[slug] ? `${BUILTIN[slug].prefix}-${String(rows[0].id).padStart(5, "0")}` : undefined;
  return NextResponse.json({ ok: true, reference, message: form.success_message });
}
