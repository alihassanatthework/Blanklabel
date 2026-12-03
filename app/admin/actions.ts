"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { sendShippedEmail } from "@/lib/server/email";
import { audit } from "@/lib/server/http";
import { adjustStock } from "@/lib/server/inventory";
import { cancelOrder, refundOrder } from "@/lib/server/orders";
import { getSettings, saveSetting } from "@/lib/server/settings";
import type { Product } from "@/types";

// Every action re-checks the role on the server: hiding a button is not protection.

const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").trim());

export async function shipOrder(fd: FormData) {
  const user = await requireStaff("orders");
  const { number, carrier, tracking } = z.object({ number: z.string().max(30), carrier: z.string().trim().min(2).max(40), tracking: z.string().trim().min(4).max(60) }).parse(Object.fromEntries(fd));
  const db = await getDb();
  const { rows } = await db.query<{ id: string; email: string }>(
    `update orders set status = 'shipped', tracking = tracking || $2::jsonb, timeline = timeline || $3::jsonb
      where number = $1 and payment_status in ('paid','partially_refunded') and status in ('paid','processing','shipped') returning id, email`,
    [number, JSON.stringify([{ carrier, number: tracking, at: new Date().toISOString() }]), JSON.stringify([{ at: new Date().toISOString(), event: `Shipped via ${carrier} ${tracking}`, by: user.email }])],
  );
  if (!rows[0]) throw new Error("Order cannot be shipped in its current state");
  await audit(user.id, "order.ship", "order", number, undefined, { carrier, tracking });
  await sendShippedEmail(rows[0].email, number, carrier, tracking);
  revalidatePath(`/admin/orders/${number}`);
}

export async function setOrderStatus(fd: FormData) {
  const user = await requireStaff("orders");
  const { number, status } = z.object({ number: z.string().max(30), status: z.enum(["processing", "delivered"]) }).parse(Object.fromEntries(fd));
  const db = await getDb();
  await db.query(`update orders set status = $2, timeline = timeline || $3::jsonb where number = $1 and payment_status = 'paid'`, [
    number,
    status,
    JSON.stringify([{ at: new Date().toISOString(), event: `Marked ${status}`, by: user.email }]),
  ]);
  await audit(user.id, "order.status", "order", number, undefined, { status });
  revalidatePath(`/admin/orders/${number}`);
}

export async function refundAction(fd: FormData) {
  const user = await requireStaff("refunds");
  const { number, amount, reason, restock } = z
    .object({ number: z.string().max(30), amount: z.string().optional(), reason: z.string().trim().min(3).max(200), restock: z.string().optional() })
    .parse(Object.fromEntries(fd));
  const db = await getDb();
  const { rows } = await db.query<{ id: string }>("select id from orders where number = $1", [number]);
  if (!rows[0]) throw new Error("Order not found");
  const cents = amount?.trim() ? Math.round(Number(amount) * 100) : null;
  await refundOrder(rows[0].id, cents, reason, user.id, restock === "on");
  await audit(user.id, "order.refund", "order", number, undefined, { cents, reason });
  revalidatePath(`/admin/orders/${number}`);
}

export async function cancelUnpaid(fd: FormData) {
  const user = await requireStaff("orders");
  const number = String(fd.get("number") ?? "");
  const db = await getDb();
  const { rows } = await db.query<{ id: string }>("select id from orders where number = $1", [number]);
  if (rows[0]) await cancelOrder(rows[0].id, `Cancelled by ${user.email}`);
  await audit(user.id, "order.cancel", "order", number);
  revalidatePath(`/admin/orders/${number}`);
}

export async function adjustInventory(fd: FormData) {
  const user = await requireStaff("inventory");
  const { sku, type, note } = z.object({ sku: z.string().max(60), type: z.enum(["adjust", "receipt"]), note: z.string().trim().max(200).optional() }).parse(Object.fromEntries(fd));
  const delta = Math.trunc(num(fd.get("delta")));
  if (!delta) return;
  if (type === "adjust" && !note) throw new Error("A reason is required for adjustments");
  await adjustStock(sku, type === "receipt" ? Math.abs(delta) : delta, type, user.id, note);
  await audit(user.id, `inventory.${type}`, "sku", sku, undefined, { delta, note });
  revalidatePath("/admin/inventory");
}

export async function saveInventoryRules(fd: FormData) {
  const user = await requireStaff("inventory");
  const sku = String(fd.get("sku") ?? "");
  const safety = Math.max(0, Math.trunc(num(fd.get("safety"))));
  const low = Math.max(0, Math.trunc(num(fd.get("low"))));
  const db = await getDb();
  await db.query("update inventory set safety_stock = least($2, on_hand), low_stock_threshold = $3 where sku = $1", [sku, safety, low]);
  await audit(user.id, "inventory.rules", "sku", sku, undefined, { safety, low });
  revalidatePath("/admin/inventory");
}

export async function saveProduct(fd: FormData) {
  const user = await requireStaff("products");
  const id = String(fd.get("id") ?? "");
  const status = z.enum(["draft", "published", "archived"]).parse(fd.get("status"));
  const db = await getDb();
  const { rows } = await db.query<{ data: Product }>("select data from products where id = $1", [id]);
  if (!rows[0]) throw new Error("Product not found");
  const before = rows[0].data;
  const tiers = before.tiers.map((t, i) => {
    const price = num(fd.get(`tier${i}`));
    // The form edits the option price ("500 Sheets" = $62.74); stored per base unit so price x units is exact.
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) throw new Error(`Invalid price for ${t.label}`);
    return { ...t, unitPrice: Math.round(price * 100) / 100 / t.minQty };
  });
  const after: Product = { ...before, tiers, name: String(fd.get("name") ?? before.name).trim().slice(0, 200) || before.name, description: String(fd.get("description") ?? before.description).slice(0, 4000) };
  await db.query("update products set data = $2::jsonb, status = $3, updated_at = now() where id = $1", [id, JSON.stringify(after), status]);
  await audit(user.id, "product.update", "product", id, { tiers: before.tiers, status }, { tiers, status });
  revalidateTag("catalog");
  revalidatePath("/admin/products");
}

export async function savePromo(fd: FormData) {
  const user = await requireStaff("promos");
  const d = z
    .object({
      code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/),
      type: z.enum(["percent", "fixed", "free_shipping"]),
      value: z.coerce.number().min(0).max(100_000),
      min: z.coerce.number().min(0).default(0),
      limit: z.string().optional(),
      ends: z.string().optional(),
    })
    .parse(Object.fromEntries(fd));
  if (d.type === "percent" && d.value > 100) throw new Error("Percent must be 0-100");
  const value = d.type === "fixed" ? Math.round(d.value * 100) : Math.round(d.value);
  const db = await getDb();
  await db.query(
    `insert into promo_codes(code, type, value, min_spend_cents, usage_limit, ends_at) values($1,$2,$3,$4,$5,$6)
     on conflict (code) do update set type = excluded.type, value = excluded.value, min_spend_cents = excluded.min_spend_cents, usage_limit = excluded.usage_limit, ends_at = excluded.ends_at, active = true`,
    [d.code, d.type, value, Math.round(d.min * 100), d.limit ? Math.trunc(Number(d.limit)) : null, d.ends ? new Date(d.ends) : null],
  );
  await audit(user.id, "promo.save", "promo", d.code, undefined, d);
  revalidatePath("/admin/promos");
}

export async function togglePromo(fd: FormData) {
  const user = await requireStaff("promos");
  const code = String(fd.get("code") ?? "");
  const db = await getDb();
  await db.query("update promo_codes set active = not active where code = $1", [code]);
  await audit(user.id, "promo.toggle", "promo", code);
  revalidatePath("/admin/promos");
}

export async function handleMessage(fd: FormData) {
  const user = await requireStaff("messages");
  const id = Math.trunc(num(fd.get("id")));
  const db = await getDb();
  await db.query("update contact_messages set status = $2 where id = $1", [id, fd.get("status") === "spam" ? "spam" : "handled"]);
  await audit(user.id, "message.handle", "message", String(id));
  revalidatePath("/admin/messages");
}

export async function saveSettings(fd: FormData) {
  const user = await requireStaff("settings");
  const cur = await getSettings();
  const policy = {
    returnsDays: Math.trunc(num(fd.get("returnsDays"))),
    restockingFeePct: num(fd.get("restockingFeePct")),
    dispatchCutoff: String(fd.get("dispatchCutoff") ?? "").trim().slice(0, 40),
    groundDays: String(fd.get("groundDays") ?? "").trim().slice(0, 20),
    expeditedDays: String(fd.get("expeditedDays") ?? "").trim().slice(0, 20),
    returnLabelPrepaid: fd.get("returnLabelPrepaid") === "on",
  };
  const shipping = {
    ...cur.shipping,
    groundCents: Math.round(num(fd.get("ground")) * 100),
    freeGroundMinCents: Math.round(num(fd.get("freeMin")) * 100),
    expeditedCents: Math.round(num(fd.get("expedited")) * 100),
    remoteSurchargeCents: Math.round(num(fd.get("remote")) * 100),
  };
  const rates: Record<string, number> = {};
  for (const part of String(fd.get("taxRates") ?? "").split(/[\s,]+/).filter(Boolean)) {
    const [st, pct] = part.split("=");
    const r = Number(pct) / 100;
    if (/^[A-Za-z]{2}$/.test(st ?? "") && r >= 0 && r < 0.2) rates[st.toUpperCase()] = r;
  }
  const tax = { rates, shippingTaxable: fd.get("shippingTaxable") === "on" };
  const nums = [policy.returnsDays, policy.restockingFeePct, shipping.groundCents, shipping.freeGroundMinCents, shipping.expeditedCents, shipping.remoteSurchargeCents];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) throw new Error("Invalid number in settings");
  await saveSetting("policy", policy);
  await saveSetting("shipping", shipping);
  await saveSetting("tax", tax);
  await audit(user.id, "settings.save", "settings", null, { policy: cur.policy, shipping: cur.shipping, tax: cur.tax }, { policy, shipping, tax });
  revalidateTag("settings");
  revalidatePath("/", "layout");
}

export async function saveRedirect(fd: FormData) {
  const user = await requireStaff("content");
  const d = z
    .object({ from: z.string().trim().regex(/^\/[^\s?#]*$/, "Start with /"), to: z.string().trim().regex(/^(\/[^\s]*|https?:\/\/[^\s]+)$/), code: z.enum(["301", "302"]) })
    .parse(Object.fromEntries(fd));
  const from = d.from.toLowerCase().replace(/\/+$/, "") || "/";
  if (from === d.to) throw new Error("Redirect points to itself");
  const db = await getDb();
  await db.query("insert into redirects(from_path, to_path, code) values($1,$2,$3) on conflict (from_path) do update set to_path = excluded.to_path, code = excluded.code", [from, d.to, Number(d.code)]);
  await audit(user.id, "redirect.save", "redirect", from, undefined, d);
  revalidatePath("/admin/redirects");
}

export async function deleteRedirect(fd: FormData) {
  const user = await requireStaff("content");
  const from = String(fd.get("from") ?? "");
  const db = await getDb();
  await db.query("delete from redirects where from_path = $1", [from]);
  await audit(user.id, "redirect.delete", "redirect", from);
  revalidatePath("/admin/redirects");
}

export async function adminSignOut() {
  const { endSession } = await import("@/lib/server/auth");
  await endSession();
  redirect("/login");
}
