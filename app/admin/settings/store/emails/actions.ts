"use server";

import { requireStaff } from "@/lib/server/auth";
import { saveCfg } from "@/lib/server/config";
import { EMAIL_DEFAULTS, TEMPLATE_DEFAULTS, emailsCfg, renderTemplate } from "@/lib/server/emails";
import { sendEmail } from "@/lib/server/email";
import { audit } from "@/lib/server/http";
import { bool, flash, str } from "@/lib/server/kit";

const BACK = "/admin/settings/store/emails";

export async function saveEmailBranding(fd: FormData) {
  const user = await requireStaff("settings");
  const c = await emailsCfg();
  const from = str(fd, "fromAddress", 200);
  if (from && !/^\S+@\S+\.\S+$/.test(from)) flash(BACK, "Enter a valid From address.", "error");
  await saveCfg("emails", { ...c, fromName: str(fd, "fromName", 80) || EMAIL_DEFAULTS.fromName, fromAddress: from || EMAIL_DEFAULTS.fromAddress, headerImage: str(fd, "headerImage", 500), footer: str(fd, "footer", 500), baseColor: /^#[0-9a-f]{6}$/i.test(str(fd, "baseColor")) ? str(fd, "baseColor") : EMAIL_DEFAULTS.baseColor });
  await audit(user.id, "settings.emails", "settings", "emails");
  flash(BACK, "Email appearance saved.");
}

export async function saveTemplate(fd: FormData) {
  const user = await requireStaff("settings");
  const id = str(fd, "id", 40);
  if (!TEMPLATE_DEFAULTS.some((t) => t.id === id)) flash(BACK, "Unknown template.", "error");
  const c = await emailsCfg();
  const recipient = str(fd, "recipient", 200);
  if (recipient && !/^\S+@\S+\.\S+$/.test(recipient)) flash(BACK, "Enter a valid recipient email.", "error");
  const templates = { ...c.templates, [id]: { enabled: bool(fd, "enabled"), recipient, subject: str(fd, "subject", 200), heading: str(fd, "heading", 200), body: str(fd, "body", 5000), plain: bool(fd, "plain") } };
  await saveCfg("emails", { ...c, templates });
  await audit(user.id, "settings.email_template", "settings", id);
  flash(`${BACK}?open=${id}`, "Template saved.");
}

export async function resetTemplate(fd: FormData) {
  await requireStaff("settings");
  const id = str(fd, "id", 40);
  const c = await emailsCfg();
  const { [id]: _drop, ...rest } = c.templates;
  void _drop;
  await saveCfg("emails", { ...c, templates: rest });
  flash(BACK, "Template reset to default.");
}

const SAMPLE = { order_number: "BL-100123", customer_name: "Alex Sample", total: "$124.50", items: "2 × Sample Label - $124.50", order_url: "https://example.com/order", order_admin_url: "https://example.com/admin", refund_amount: "$20.00", note: "Sample note", link: "https://example.com/link", product: "Sample Label", sku: "SAMPLE-1", qty: "3" };
export async function sendTestEmail(fd: FormData) {
  const user = await requireStaff("settings");
  const id = str(fd, "id", 40), to = str(fd, "to", 200) || user.email;
  const r = await renderTemplate(id, SAMPLE);
  if (!r) flash(BACK, "Unknown template.", "error");
  const ok = await sendEmail({ to, kind: "test", subject: `[Test] ${r!.subject}`, html: r!.html, text: r!.text });
  flash(`${BACK}?open=${id}`, ok ? `Test email sent to ${to}.` : "Email provider is not configured; the test was logged on the server only.", ok ? "ok" : "warn");
}
