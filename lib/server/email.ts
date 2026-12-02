import "server-only";
import { SITE_URL } from "@/lib/config";
import { money } from "@/lib/utils";
import { getDb } from "./db";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? (process.env.NODE_ENV === "production" ? SITE_URL : "http://localhost:3000");

interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  kind: string;
}

/** Sends through Resend when RESEND_API_KEY is set, otherwise logs. Every attempt is recorded in email_outbox. Never throws. */
export async function sendEmail(m: Mail): Promise<boolean> {
  const db = await getDb();
  let status = "logged";
  let error: string | null = null;
  try {
    const key = process.env.RESEND_API_KEY;
    if (key) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM ?? "BlankLabels <orders@blanklabels.com>",
          to: m.to,
          subject: m.subject,
          html: m.html,
          text: m.text,
        }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
      status = "sent";
    } else {
      console.log(`[email:${m.kind}] to=${m.to} subject="${m.subject}"\n${m.text}`);
    }
  } catch (e) {
    status = "failed";
    error = e instanceof Error ? e.message : String(e);
    console.error("[email] failed", error);
  }
  await db.query("insert into email_outbox(to_addr, subject, kind, status, error) values($1,$2,$3,$4,$5)", [m.to, m.subject, m.kind, status, error]).catch(() => {});
  return status !== "failed";
}

const wrap = (title: string, body: string) =>
  `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0B1F3A"><h1 style="font-size:20px">${esc(title)}</h1>${body}<p style="color:#667;font-size:12px;margin-top:32px">BlankLabels.com · 3700 Rose Lake Drive, Charlotte, NC 28217</p></div>`;

export function sendVerifyEmail(to: string, token: string) {
  const url = `${siteUrl()}/verify-email?token=${token}`;
  return sendEmail({
    to,
    kind: "verify",
    subject: "Confirm your BlankLabels account",
    text: `Confirm your email: ${url}\n\nThis link expires in 48 hours.`,
    html: wrap("Confirm your email", `<p><a href="${esc(url)}">Confirm my email address</a></p><p>This link expires in 48 hours.</p>`),
  });
}

export function sendResetEmail(to: string, token: string) {
  const url = `${siteUrl()}/reset-password?token=${token}`;
  return sendEmail({
    to,
    kind: "reset",
    subject: "Reset your BlankLabels password",
    text: `Reset your password: ${url}\n\nThis link expires in 1 hour and can be used once. If you did not ask for this, ignore this email.`,
    html: wrap("Reset your password", `<p><a href="${esc(url)}">Choose a new password</a></p><p>The link expires in 1 hour and works once. If you did not request it, ignore this email.</p>`),
  });
}

export interface OrderMailData {
  number: string;
  email: string;
  lookupToken: string;
  lines: { name: string; qty: number; lineCents: number }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  address: { name: string; line1: string; city: string; state: string; zip: string };
}

export function sendOrderConfirmation(o: OrderMailData) {
  const url = `${siteUrl()}/checkout/success?order=${o.number}&token=${o.lookupToken}`;
  const rows = o.lines.map((l) => `<tr><td>${esc(l.qty)} × ${esc(l.name)}</td><td align="right">${money(l.lineCents / 100)}</td></tr>`).join("");
  const sum = (label: string, c: number) => (c ? `<tr><td>${label}</td><td align="right">${money(c / 100)}</td></tr>` : "");
  const html = wrap(
    `Thanks - order ${o.number} is confirmed`,
    `<table width="100%" cellpadding="6" style="border-collapse:collapse">${rows}${sum("Discount", -o.discountCents)}${sum("Shipping", o.shippingCents)}${sum("Tax", o.taxCents)}<tr><td><b>Total</b></td><td align="right"><b>${money(o.totalCents / 100)}</b></td></tr></table>
     <p>Shipping to ${esc(o.address.name)}, ${esc(o.address.line1)}, ${esc(o.address.city)}, ${esc(o.address.state)} ${esc(o.address.zip)}.</p>
     <p><a href="${esc(url)}">View your order</a></p>`,
  );
  const text = `Order ${o.number} confirmed.\n${o.lines.map((l) => `${l.qty} x ${l.name} - ${money(l.lineCents / 100)}`).join("\n")}\nTotal: ${money(o.totalCents / 100)}\n${url}`;
  return sendEmail({ to: o.email, kind: "order-confirmation", subject: `Order ${o.number} confirmed`, html, text });
}

export function sendShippedEmail(to: string, number: string, carrier: string, tracking: string) {
  const text = `Your order ${number} has shipped via ${carrier}. Tracking number: ${tracking}`;
  return sendEmail({ to, kind: "shipped", subject: `Order ${number} has shipped`, text, html: wrap(`Order ${number} has shipped`, `<p>${esc(text)}</p>`) });
}

export function sendStaffNotice(subject: string, text: string) {
  const to = process.env.STAFF_EMAIL ?? "info@blanklabels.com";
  return sendEmail({ to, kind: "staff", subject, text, html: wrap(subject, `<pre style="white-space:pre-wrap;font-family:inherit">${esc(text)}</pre>`) });
}
