import "server-only";
import { z } from "zod";
import { tierFor } from "@/lib/pricing";
import type { Product } from "@/types";
import { getDb, type Queryable } from "./db";
import { getSettings, type AppSettings } from "./settings";

export const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AA AE AP".split(" "),
);

export const cartLinesSchema = z
  .array(z.object({ productId: z.string().min(1).max(64), qty: z.number().int().min(1).max(10_000) }))
  .min(1, "Your cart is empty")
  .max(100);

export interface QuoteInput {
  lines: { productId: string; qty: number }[];
  promo?: string | null;
  delivery: "ground" | "expedited";
  state?: string | null;
}

export interface PricedLine {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  unitCents: number;
  lineCents: number;
  available: number;
  ok: boolean;
}

export interface Quote {
  lines: PricedLine[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  taxRate: number;
  promo: { code: string; valid: boolean; message: string } | null;
  stockOk: boolean;
}

const toCents = (dollars: number) => Math.round(dollars * 100);

async function loadProducts(q: Queryable, ids: string[]) {
  const { rows } = await q.query<{ data: Product; available: number }>(
    `select p.data, greatest(i.on_hand - i.reserved - i.safety_stock, 0) as available
       from products p join inventory i on i.sku = p.sku
      where p.id = any($1::text[]) and p.status = 'published'`,
    [ids],
  );
  return new Map(rows.map((r) => [r.data.id, r]));
}

interface PromoResult {
  discountCents: number;
  freeShipping: boolean;
  info: { code: string; valid: boolean; message: string };
}

export async function evaluatePromo(q: Queryable, code: string | null | undefined, subtotalCents: number): Promise<PromoResult | null> {
  if (!code?.trim()) return null;
  const c = code.trim().toUpperCase();
  const { rows } = await q.query<{
    type: "percent" | "fixed" | "free_shipping";
    value: number;
    min_spend_cents: number;
    usage_limit: number | null;
    used: number;
    starts_at: Date | null;
    ends_at: Date | null;
    active: boolean;
  }>("select type, value, min_spend_cents, usage_limit, used, starts_at, ends_at, active from promo_codes where code = $1", [c]);
  const p = rows[0];
  const bad = (message: string): PromoResult => ({ discountCents: 0, freeShipping: false, info: { code: c, valid: false, message } });
  const now = Date.now();
  if (!p || !p.active) return bad("That code isn't valid.");
  if (p.starts_at && new Date(p.starts_at).getTime() > now) return bad("That code isn't active yet.");
  if (p.ends_at && new Date(p.ends_at).getTime() < now) return bad("That code has expired.");
  if (p.usage_limit !== null && p.used >= p.usage_limit) return bad("That code has reached its usage limit.");
  if (subtotalCents < p.min_spend_cents) return bad(`Spend $${(p.min_spend_cents / 100).toFixed(2)} or more to use this code.`);
  const discountCents =
    p.type === "percent" ? Math.round((subtotalCents * p.value) / 100) : p.type === "fixed" ? Math.min(p.value, subtotalCents) : 0;
  return { discountCents, freeShipping: p.type === "free_shipping", info: { code: c, valid: true, message: "Code applied." } };
}

export function shippingFor(s: AppSettings["shipping"], delivery: "ground" | "expedited", state: string | null | undefined, subtotalAfterDiscount: number, freeShippingPromo: boolean) {
  let cents: number;
  if (delivery === "expedited") cents = s.expeditedCents;
  else cents = freeShippingPromo || subtotalAfterDiscount >= s.freeGroundMinCents ? 0 : s.groundCents;
  if (state && s.remoteStates.includes(state)) cents += s.remoteSurchargeCents;
  return cents;
}

/**
 * Server-side price authority. The client sends only product ids, quantities, a promo code and a delivery choice -
 * never a price or total. Everything else is recalculated here from the database.
 */
export async function priceCart(input: QuoteInput, q?: Queryable): Promise<Quote> {
  const db = q ?? (await getDb());
  const settings = await getSettings(db);
  const merged = new Map<string, number>();
  for (const l of input.lines) merged.set(l.productId, Math.min((merged.get(l.productId) ?? 0) + l.qty, 10_000));
  const products = await loadProducts(db, [...merged.keys()]);

  const lines: PricedLine[] = [];
  for (const [productId, qty] of merged) {
    const row = products.get(productId);
    if (!row) continue; // unknown/unpublished products are dropped
    const p = row.data;
    const unit = tierFor(p, qty).unitPrice;
    const unitCents = toCents(unit);
    // Tier prices can carry sub-cent precision (e.g. $6.0834 per 25-sheet pack), so the line total is rounded once, not per unit.
    const lineCents = Math.round(unit * qty * 100);
    lines.push({ productId, sku: p.sku, name: p.shortName ?? p.name, qty, unitCents, lineCents, available: row.available, ok: qty <= row.available });
  }
  const subtotalCents = lines.reduce((s, l) => s + l.lineCents, 0);
  const promo = await evaluatePromo(db, input.promo, subtotalCents);
  const discountCents = Math.min(promo?.discountCents ?? 0, subtotalCents);
  const state = input.state?.toUpperCase() ?? null;
  const shippingCents = lines.length ? shippingFor(settings.shipping, input.delivery, state, subtotalCents - discountCents, !!promo?.freeShipping) : 0;
  const taxRate = (state && settings.tax.rates[state]) || 0;
  const taxBase = subtotalCents - discountCents + (settings.tax.shippingTaxable ? shippingCents : 0);
  const taxCents = Math.round(taxBase * taxRate);
  return {
    lines,
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents: subtotalCents - discountCents + shippingCents + taxCents,
    taxRate,
    promo: promo?.info ?? null,
    stockOk: lines.length > 0 && lines.every((l) => l.ok),
  };
}
