import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/server/db";
import { sendEmail, sendStaffNotice } from "@/lib/server/email";
import { clientIp, fail, parseBody, rateLimit, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  phone: z.string().trim().max(30).refine((v) => v === "" || /^[0-9+()\-.\s]{7,20}$/.test(v), "Enter a valid phone number"),
  topic: z.enum(["Order question", "Product help", "Custom quote", "Bulk pricing", "Other"]),
  message: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(4000),
  website: z.string().max(0).optional(), // honeypot: real people leave it empty
  turnstileToken: z.string().max(2048).optional(),
});

async function turnstileOk(token: string | undefined, ip: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // not configured: honeypot + rate limit only
  if (!token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
  });
  return ((await res.json()) as { success?: boolean }).success === true;
}

/** POST /api/forms/contact - stores the message, notifies staff and sends the customer an acknowledgement. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const ip = clientIp(req);
  if (!(await rateLimit(`contact:${ip}`, 5, 3600))) return fail(429, "You've sent several messages already. Please call us or try again later.");
  const p = await parseBody(req, schema);
  if ("res" in p) return p.res;
  const d = p.data;
  if (d.website) return NextResponse.json({ ok: true }); // bot: silently accept, store nothing
  if (!(await turnstileOk(d.turnstileToken, ip))) return fail(400, "Bot check failed. Please reload and try again.");

  const db = await getDb();
  await db.query("insert into contact_messages(name, email, phone, topic, message, ip) values($1,$2,$3,$4,$5,$6)", [d.name, d.email, d.phone || null, d.topic, d.message, ip]);
  await sendStaffNotice(`Website contact: ${d.topic}`, `From: ${d.name} <${d.email}> ${d.phone}\n\n${d.message}`);
  await sendEmail({
    to: d.email,
    kind: "contact-ack",
    subject: "We got your message - BlankLabels",
    text: `Hi ${d.name},\n\nThanks for contacting BlankLabels. We received your message about "${d.topic}" and will reply by email or phone during business hours.\n\nBlankLabels.com`,
    html: `<p>Hi ${d.name.replace(/[<>&"]/g, "")},</p><p>Thanks for contacting BlankLabels. We received your message about &ldquo;${d.topic}&rdquo; and will reply by email or phone during business hours.</p>`,
  });
  return NextResponse.json({ ok: true });
}
