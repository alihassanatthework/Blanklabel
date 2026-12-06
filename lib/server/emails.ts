import "server-only";
import { money } from "@/lib/utils";
import { cfg } from "./config";
import { sendEmail, siteUrl } from "./email";
import type { OrderRow } from "./orders";

export interface EmailTemplate { id: string; label: string; to: "customer" | "admin"; enabled: boolean; recipient?: string; subject: string; heading: string; body: string; plain: boolean }
export interface EmailsCfg { fromName: string; fromAddress: string; headerImage: string; footer: string; baseColor: string; templates: Record<string, Partial<EmailTemplate>> }

export const EMAIL_DEFAULTS: EmailsCfg = { fromName: "BlankLabels", fromAddress: "orders@blanklabels.com", headerImage: "", footer: "BlankLabels.com · 3700 Rose Lake Drive, Charlotte, NC 28217", baseColor: "#0B1F3A", templates: {} };

const T = (id: string, label: string, to: "customer" | "admin", subject: string, heading: string, body: string, enabled = true): EmailTemplate => ({ id, label, to, enabled, subject, heading, body, plain: false });
export const TEMPLATE_DEFAULTS: EmailTemplate[] = [
  T("new_order", "New order (to admin)", "admin", "[{site}] New order {order_number}", "New order: {order_number}", "You received an order from {customer_name}.\n\n{items}\n\nTotal: {total}\n{order_admin_url}"),
  T("cancelled_order", "Cancelled order (to admin)", "admin", "[{site}] Order {order_number} cancelled", "Order cancelled: {order_number}", "Order {order_number} from {customer_name} was cancelled."),
  T("failed_order", "Failed order (to admin)", "admin", "[{site}] Order {order_number} failed", "Order failed: {order_number}", "Payment for order {order_number} from {customer_name} failed."),
  T("on_hold", "Order on hold", "customer", "Your {site} order {order_number} is on hold", "Your order is on hold", "Your order {order_number} is on hold until we confirm payment.\n\n{items}\n\nTotal: {total}\n{order_url}"),
  T("processing", "Processing order", "customer", "Your {site} order {order_number} is being processed", "Thank you for your order", "We have received your order {order_number} and it is being processed.\n\n{items}\n\nTotal: {total}\n{order_url}"),
  T("completed", "Completed order", "customer", "Your {site} order {order_number} is complete", "Your order is complete", "Your order {order_number} is complete. Thank you for shopping with us.\n\n{items}\n{order_url}"),
  T("refunded", "Refunded order", "customer", "Your {site} order {order_number} has been refunded", "Your order has been refunded", "Your order {order_number} has been refunded ({refund_amount}). It can take a few business days to appear on your statement.\n\n{note}"),
  T("customer_invoice", "Customer invoice", "customer", "Invoice for order {order_number} on {site}", "Invoice for order {order_number}", "Here are the details of your order.\n\n{items}\n\nTotal: {total}\n{order_url}"),
  T("customer_note", "Customer note", "customer", "A note about your {site} order {order_number}", "A note was added to your order", "{note}\n\n{order_url}"),
  T("review_request", "Review request (after delivery)", "customer", "How are your labels from order {order_number}?", "How did we do?", "Hi {customer_name},\n\nYour order {order_number} is complete. We'd love to know what you think of what you received:\n\n{items}\n\nRate and review your products here (it takes a minute):\n{review_url}\n\nYour review is checked by our team before it appears on the product page. Thank you for helping other customers choose the right labels."),
  T("new_review", "New review (to admin)", "admin", "[{site}] New {rating}-star review awaiting approval", "New review to approve", "{author} reviewed {product} ({rating}/5) from order {order_number}.\n\n{body}\n\nApprove or reject it here: {admin_url}"),
  T("reset_password", "Reset password", "customer", "Password reset for {site}", "Password reset request", "Follow the link to choose a new password: {link}"),
  T("new_account", "New account", "customer", "Your {site} account", "Welcome to {site}", "Your account has been created. {link}"),
  T("low_stock", "Low stock (to admin)", "admin", "[{site}] Low stock: {product}", "Low stock", "{product} ({sku}) is running low: {qty} left."),
  T("no_stock", "Out of stock (to admin)", "admin", "[{site}] Out of stock: {product}", "Out of stock", "{product} ({sku}) is out of stock."),
  T("backorder", "Backorder (to admin)", "admin", "[{site}] Backorder: {product}", "Backorder", "{product} ({sku}) was ordered while out of stock on order {order_number}."),
];

export async function emailsCfg() { return cfg("emails", EMAIL_DEFAULTS); }
export async function getTemplate(id: string): Promise<EmailTemplate | null> {
  const base = TEMPLATE_DEFAULTS.find((t) => t.id === id);
  if (!base) return null;
  const c = await emailsCfg();
  return { ...base, ...(c.templates[id] ?? {}) };
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`);

export function orderVars(o: OrderRow, extra: Record<string, string> = {}): Record<string, string> {
  return {
    site: "BlankLabels.com", order_number: o.number, customer_name: `${o.customer.firstName} ${o.customer.lastName}`.trim(), total: money(o.totalCents / 100),
    items: o.lines.map((l) => `${l.qty} × ${l.name} - ${money(l.lineCents / 100)}`).join("\n"),
    order_url: `${siteUrl()}/checkout/success?order=${o.number}&token=${o.lookupToken}`, order_admin_url: `${siteUrl()}/admin/orders/${o.number}`,
    refund_amount: money(o.refundedCents / 100), note: "", ...extra,
  };
}

/** Render a template (subject, heading, body with {placeholders}) into branded HTML + plain text. */
export async function renderTemplate(id: string, vars: Record<string, string>) {
  const [t, c] = await Promise.all([getTemplate(id), emailsCfg()]);
  if (!t) return null;
  const v = { site: "BlankLabels.com", ...vars };
  const subject = fill(t.subject, v), heading = fill(t.heading, v), body = fill(t.body, v);
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0B1F3A">${c.headerImage ? `<img src="${esc(c.headerImage)}" alt="" style="max-width:100%">` : ""}<h1 style="font-size:20px;color:${esc(c.baseColor)}">${esc(heading)}</h1><div style="white-space:pre-wrap;font-size:14px;line-height:1.5">${esc(body).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</div><p style="color:#667;font-size:12px;margin-top:32px">${esc(c.footer)}</p></div>`;
  return { template: t, subject, html, text: `${heading}\n\n${body}\n\n${c.footer}` };
}

/** Send a template email if it is enabled. Admin templates go to the configured recipient (or STAFF_EMAIL). */
export async function sendTemplate(id: string, to: string | null, vars: Record<string, string>): Promise<boolean> {
  const r = await renderTemplate(id, vars);
  if (!r || !r.template.enabled) return false;
  const dest = r.template.to === "admin" ? (r.template.recipient || process.env.STAFF_EMAIL || "info@blanklabels.com") : to;
  if (!dest) return false;
  return sendEmail({ to: dest, kind: id, subject: r.subject, html: r.html, text: r.template.plain ? r.text : r.text });
}
export const notifyOrder = (id: string, o: OrderRow, extra?: Record<string, string>) => sendTemplate(id, o.email, orderVars(o, extra));
