"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, idsFrom, intOr, str } from "@/lib/server/kit";
import { addNote, ensureInvoiceNo, getOrder, recalc, refundAdvanced, setStatus } from "@/lib/server/order-admin";
import { notifyOrder } from "@/lib/server/emails";
import { sendShippedEmail } from "@/lib/server/email";

const dollars = (fd: FormData, k: string) => Math.max(0, Math.round((Number(String(fd.get(k) ?? "0").replace(/[$,]/g, "")) || 0) * 100));
const back = (fd: FormData, d = "/admin/orders") => { const b = str(fd, "back", 500); return b.startsWith("/admin") ? b : d; };
const here = (n: string) => `/admin/orders/${n}`;

export async function bulkOrders(fd: FormData) {
  const user = await requireStaff("orders");
  const op = str(fd, "op"), ids = idsFrom(fd), to = back(fd);
  if (!op || !ids.length) flash(to, "Choose an action and at least one order.", "warn");
  const db = await getDb();
  if (op === "print_invoice" || op === "print_slip") return flash(`/admin/orders/print?type=${op === "print_slip" ? "slip" : "invoice"}&ids=${ids.join(",")}`, `Printing ${ids.length} order(s)`, "info");
  let ok = 0, bad = 0;
  for (const number of ids) {
    if (op.startsWith("status:")) { (await setStatus(number, op.slice(7), user)) ? bad++ : ok++; }
    else if (op === "trash") { const r = await db.query("update orders set trashed_at = now() where number = $1 and trashed_at is null", [number]); r.rowCount ? ok++ : bad++; }
    else if (op === "restore") { const r = await db.query("update orders set trashed_at = null where number = $1 and trashed_at is not null", [number]); r.rowCount ? ok++ : bad++; }
    else if (op === "delete") { const r = await db.query("delete from orders where number = $1 and trashed_at is not null and payment_status <> 'paid'", [number]); r.rowCount ? ok++ : bad++; }
  }
  await audit(user.id, `order.bulk.${op}`, "order", ids.join(","));
  revalidatePath("/admin/orders");
  flash(to, `${ok} order(s) updated${bad ? `, ${bad} skipped (not allowed in their current state)` : ""}.`, bad && !ok ? "error" : "ok");
}

export async function changeStatus(fd: FormData) {
  const user = await requireStaff("orders");
  const n = str(fd, "number");
  const err = await setStatus(n, str(fd, "status"), user);
  revalidatePath(here(n));
  flash(here(n), err ?? "Status updated.", err ? "error" : "ok");
}

export async function noteAction(fd: FormData) {
  const user = await requireStaff("orders");
  const n = str(fd, "number"), note = str(fd, "note", 2000);
  const o = await getOrder(await getDb(), n);
  if (!o || !note) flash(here(n), "Write a note first.", "warn");
  await addNote(o!.id, note, { customer: str(fd, "kind") === "customer", author: user.email });
  flash(here(n), str(fd, "kind") === "customer" ? "Note added and emailed to the customer." : "Private note added.");
}

export async function deleteNote(fd: FormData) {
  await requireStaff("orders");
  const n = str(fd, "number");
  await (await getDb()).query("delete from order_notes where id = $1 and system = false", [intOr(fd, "id")]);
  flash(here(n), "Note deleted.");
}

export async function shipAction(fd: FormData) {
  const user = await requireStaff("orders");
  const n = str(fd, "number"), carrier = str(fd, "carrier", 40), tracking = str(fd, "tracking", 60);
  if (carrier.length < 2 || tracking.length < 4) flash(here(n), "Carrier and tracking number are required.", "error");
  const db = await getDb();
  const { rows } = await db.query<{ email: string }>(
    `update orders set status = 'shipped', tracking = tracking || $2::jsonb, timeline = timeline || $3::jsonb
      where number = $1 and payment_status in ('paid','partially_refunded') and status in ('paid','processing','shipped','on_hold') returning email`,
    [n, JSON.stringify([{ carrier, number: tracking, at: new Date().toISOString() }]), JSON.stringify([{ at: new Date().toISOString(), event: `Shipped via ${carrier} ${tracking}`, by: user.email }])]);
  if (!rows[0]) flash(here(n), "This order cannot be shipped in its current state.", "error");
  await sendShippedEmail(rows[0].email, n, carrier, tracking);
  await audit(user.id, "order.ship", "order", n, undefined, { carrier, tracking });
  flash(here(n), "Marked shipped and customer emailed.");
}

export async function refundAction(fd: FormData) {
  const user = await requireStaff("refunds");
  const n = str(fd, "number");
  const o = await getOrder(await getDb(), n);
  if (!o) flash("/admin/orders", "Order not found.", "error");
  const lines = o!.lines.map((l, i) => ({ index: i, qty: Math.max(0, intOr(fd, `q${i}`)) })).filter((l) => l.qty > 0);
  let amount = dollars(fd, "amount");
  if (!amount) amount = lines.reduce((s, l) => s + o!.lines[l.index].unitCents * Math.min(l.qty, o!.lines[l.index].qty), 0);
  const err = await refundAdvanced(n, { lines, amountCents: amount, reason: str(fd, "reason", 200) || "No reason given", method: str(fd, "method") === "manual" ? "manual" : "gateway", restock: fd.get("restock") === "on", by: user });
  flash(here(n), err ?? "Refund issued.", err ? "error" : "ok");
}

export async function editOrder(fd: FormData) {
  const user = await requireStaff("orders");
  const n = str(fd, "number");
  const db = await getDb();
  const o = await getOrder(db, n);
  if (!o) flash("/admin/orders", "Order not found.", "error");
  const money = o!.paymentStatus === "paid" || o!.paymentStatus === "partially_refunded";
  const lines = o!.lines.map((l, i) => ({ ...l }));
  const removed: number[] = [];
  if (!money) {
    lines.forEach((l, i) => {
      const q = intOr(fd, `q${i}`, l.qty);
      if (q <= 0) removed.push(i); else { l.qty = q; l.lineCents = l.unitCents * q; l.units = q * (l.option ?? 1); }
    });
  }
  const kept = lines.filter((_, i) => !removed.includes(i));
  const fees: { label: string; cents: number }[] = [];
  for (let i = 0; i < 5; i++) { const label = str(fd, `fee_l${i}`, 60); const cents = dollars(fd, `fee_c${i}`); if (label && cents) fees.push({ label, cents }); }
  const next = { lines: kept, fees, discountCents: money ? o!.discountCents : dollars(fd, "discount"), shippingCents: money ? o!.shippingCents : dollars(fd, "shipping"), taxCents: money ? o!.taxCents : dollars(fd, "tax") };
  const t = recalc(next);
  const email = str(fd, "email", 200).toLowerCase() || o!.email;
  const customer = { ...o!.customer, firstName: str(fd, "firstName", 60), lastName: str(fd, "lastName", 60), company: str(fd, "company", 80), phone: str(fd, "phone", 30), email };
  const addr = { name: `${customer.firstName} ${customer.lastName}`.trim(), line1: str(fd, "line1", 120), city: str(fd, "city", 60), state: str(fd, "state", 40), zip: str(fd, "zip", 12) };
  await db.query(
    `update orders set lines = $2::jsonb, fees = $3::jsonb, subtotal_cents = $4, discount_cents = $5, shipping_cents = $6, tax_cents = $7, total_cents = $8, customer = $9::jsonb, shipping_address = $10::jsonb, email = $11,
       billing = $12::jsonb, timeline = timeline || $13::jsonb where id = $1`,
    [o!.id, JSON.stringify(kept), JSON.stringify(fees), t.subtotalCents, next.discountCents, next.shippingCents, next.taxCents, t.totalCents, JSON.stringify(customer), JSON.stringify(addr), email,
      JSON.stringify({ name: str(fd, "bName", 120), line1: str(fd, "bLine1", 120), city: str(fd, "bCity", 60), state: str(fd, "bState", 40), zip: str(fd, "bZip", 12) }),
      JSON.stringify([{ at: new Date().toISOString(), event: `Order edited${money ? " (addresses/customer only: payment already captured)" : ""}`, by: user.email }])]);
  await audit(user.id, "order.edit", "order", n, { total: o!.totalCents }, { total: t.totalCents });
  revalidatePath(here(n));
  flash(here(n), money ? "Customer and address details saved. Items and amounts are locked after payment; use a refund to adjust." : "Order updated and totals recalculated.");
}

export async function resendEmail(fd: FormData) {
  await requireStaff("orders");
  const n = str(fd, "number"), kind = str(fd, "kind");
  const o = await getOrder(await getDb(), n);
  if (!o) flash("/admin/orders", "Order not found.", "error");
  const map: Record<string, string> = { invoice: "customer_invoice", processing: "processing", completed: "completed", new_order: "new_order" };
  if (!map[kind]) flash(here(n), "Unknown email.", "error");
  const sent = await notifyOrder(map[kind], o!);
  flash(here(n), sent ? "Email sent." : "That email template is disabled (Settings → Emails).", sent ? "ok" : "warn");
}

/** Mark a manual / on-hold order paid: takes stock and moves it to processing. */
export async function markPaid(fd: FormData) {
  const user = await requireStaff("orders");
  const n = str(fd, "number"), ref = str(fd, "ref", 80) || "manual";
  const db = await getDb();
  const o = await getOrder(db, n);
  if (!o) flash("/admin/orders", "Order not found.", "error");
  if (o!.paymentStatus === "paid") flash(here(n), "Already paid.", "warn");
  const short: string[] = [];
  await db.tx(async (t) => {
    for (const l of o!.lines) {
      const units = l.units ?? l.qty * (l.option ?? 1);
      const r = await t.query("update inventory set on_hand = on_hand - $2 where sku = $1 and on_hand - $2 >= 0", [l.sku, units]);
      if (!r.rowCount) { short.push(l.sku); continue; }
      await t.query("insert into inventory_movements(sku, qty, type, ref_type, ref_id, user_id, note) values($1,$2,'sale','order',$3,$4,$5)", [l.sku, -units, o!.id, user.id, `Manual order ${n}`]);
    }
    await t.query(`update orders set payment_status = 'paid', status = case when status in ('draft','on_hold','pending_payment') then 'processing' else status end, paid_at = now(), payment_provider = coalesce(payment_provider,'manual'),
        timeline = timeline || $2::jsonb where id = $1`, [o!.id, JSON.stringify([{ at: new Date().toISOString(), event: `Marked paid (${ref})${short.length ? `; insufficient stock for ${short.join(", ")} - adjust inventory` : ""}`, by: user.email }])]);
  });
  await notifyOrder("processing", (await getOrder(db, n))!);
  await audit(user.id, "order.paid", "order", n);
  flash(here(n), short.length ? `Marked paid. Not enough stock for ${short.join(", ")}: adjust inventory.` : "Marked paid and customer emailed.", short.length ? "warn" : "ok");
}

export async function createOrder(fd: FormData) {
  const user = await requireStaff("orders");
  const db = await getDb();
  const lines: { productId: string; sku: string; name: string; qty: number; unitCents: number; lineCents: number; option?: number; optionLabel?: string; units?: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const sku = str(fd, `sku${i}`, 60), qty = intOr(fd, `qty${i}`);
    if (!sku || qty <= 0) continue;
    const { rows } = await db.query<{ id: string; sku: string; name: string; unit: number; min: number; label: string }>(
      `select id, data->>'sku' as sku, data->>'name' as name, (data->'tiers'->0->>'unitPrice')::float as unit, (data->'tiers'->0->>'minQty')::int as min, data->'tiers'->0->>'label' as label from products where data->>'sku' = $1 and trashed_at is null`, [sku]);
    if (!rows[0]) flash("/admin/orders/new", `Unknown SKU "${sku}".`, "error");
    const p = rows[0], override = str(fd, `price${i}`);
    const unitCents = override ? Math.round(Number(override) * 100) : Math.round(p.unit * p.min * 100);
    lines.push({ productId: p.id, sku: p.sku, name: p.name, qty, unitCents, lineCents: unitCents * qty, option: p.min, optionLabel: p.label, units: qty * p.min });
  }
  if (!lines.length) flash("/admin/orders/new", "Add at least one product line.", "error");
  const email = str(fd, "email", 200).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) flash("/admin/orders/new", "A valid customer email is required.", "error");
  const customer = { firstName: str(fd, "firstName", 60), lastName: str(fd, "lastName", 60), company: str(fd, "company", 80), phone: str(fd, "phone", 30), email };
  const addr = { name: `${customer.firstName} ${customer.lastName}`.trim(), line1: str(fd, "line1", 120), city: str(fd, "city", 60), state: str(fd, "state", 40), zip: str(fd, "zip", 12) };
  const fees: { label: string; cents: number }[] = [];
  const label = str(fd, "fee_l", 60), fee = dollars(fd, "fee_c");
  if (label && fee) fees.push({ label, cents: fee });
  const base = { lines, fees, discountCents: dollars(fd, "discount"), shippingCents: dollars(fd, "shipping"), taxCents: dollars(fd, "tax") };
  const t = recalc(base);
  const { rows } = await db.query<{ number: string; id: string }>(
    `insert into orders(number, lookup_token, email, status, lines, fees, subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, delivery, customer, shipping_address, billing, manual, customer_note, created_by, payment_method, timeline)
     values('BL-' || nextval('order_seq'), $1,$2,'on_hold',$3::jsonb,$4::jsonb,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$12::jsonb,true,$13,$14,$15,$16::jsonb) returning number, id`,
    [randomBytes(18).toString("base64url"), email, JSON.stringify(lines), JSON.stringify(fees), t.subtotalCents, base.discountCents, base.shippingCents, base.taxCents, t.totalCents,
      str(fd, "delivery", 30) || "ground", JSON.stringify(customer), JSON.stringify(addr), str(fd, "customerNote", 500), user.id, str(fd, "payment", 40) || "manual",
      JSON.stringify([{ at: new Date().toISOString(), event: "Order created manually", by: user.email }])]);
  await audit(user.id, "order.create", "order", rows[0].number);
  if (fd.get("paid") === "on") {
    const f = new FormData(); f.set("number", rows[0].number); f.set("ref", str(fd, "payment", 40) || "manual");
    return markPaid(f);
  }
  if (fd.get("invoice") === "on") await notifyOrder("customer_invoice", (await getOrder(db, rows[0].number))!);
  flash(here(rows[0].number), "Order created (on hold). Mark it paid when payment arrives.");
}

export async function invoiceNo(fd: FormData) {
  await requireStaff("orders");
  const n = str(fd, "number");
  const o = await getOrder(await getDb(), n);
  if (o) await ensureInvoiceNo(o.id);
  flash(here(n), "Invoice number assigned.");
}
