import "server-only";
import { z } from "zod";
import { optionFor, optionsOf } from "@/lib/pricing";
import type { Product } from "@/types";
import { getDb, type Queryable } from "./db";
import { getSettings, type AppSettings } from "./settings";

export const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AA AE AP".split(" "),
);

/** One cart line = a product in one option (base units, e.g. 500 for "500 Sheets") x a quantity of that option. */
export const cartLineSchema = z.object({
  productId: z.string().min(1).max(64),
  qty: z.number().int().min(1).max(10_000),
  option: z.number().int().min(1).max(1_000_000).optional(),
});

export const cartLinesSchema = z
  .array(cartLineSchema)
  .min(1, "Your cart is empty")
  .max(100);

export interface QuoteInput {
  lines: { productId: string; qty: number; option?: number }[];
  promo?: string | null;
  delivery: "ground" | "expedited";
  state?: string | null;
  email?: string | null;
}

export interface PricedLine {
  productId: string;
  sku: string;
  name: string;
  /** Quantity of the option. */
  qty: number;
  /** Base units in the option (e.g. 500 sheets) and its label ("500 Sheets"). */
  option: number;
  optionLabel: string;
  /** Base units this line takes from stock (option x qty). */
  units: number;
  /** Price of one option. */
  unitCents: number;
  lineCents: number;
  /** Available stock for the product, in base units. */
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

export interface PromoLine { productId: string; categoryId?: string; onSale?: boolean; qty: number; lineCents: number }
type PromoRow = {
  type: "percent" | "fixed" | "fixed_product" | "free_shipping"; value: number; min_spend_cents: number; max_spend_cents: number | null; usage_limit: number | null; used: number;
  starts_at: Date | null; ends_at: Date | null; active: boolean; trashed_at: Date | null; individual_use: boolean; exclude_sale: boolean; product_ids: string[]; excluded_product_ids: string[];
  category_ids: string[]; excluded_category_ids: string[]; allowed_emails: string[]; per_user_limit: number | null; limit_items: number | null; free_shipping: boolean; used_by: string[];
};

export async function evaluatePromo(q: Queryable, code: string | null | undefined, subtotalCents: number, ctx: { lines?: PromoLine[]; email?: string | null } = {}): Promise<PromoResult | null> {
  if (!code?.trim()) return null;
  const c = code.trim().toUpperCase();
  const { rows } = await q.query<PromoRow>("select * from promo_codes where code = $1", [c]);
  const p = rows[0];
  const bad = (message: string): PromoResult => ({ discountCents: 0, freeShipping: false, info: { code: c, valid: false, message } });
  const now = Date.now();
  if (!p || !p.active || p.trashed_at) return bad("That code isn't valid.");
  if (p.starts_at && new Date(p.starts_at).getTime() > now) return bad("That code isn't active yet.");
  if (p.ends_at && new Date(p.ends_at).getTime() < now) return bad("That code has expired.");
  if (p.usage_limit !== null && p.used >= p.usage_limit) return bad("That code has reached its usage limit.");
  if (subtotalCents < p.min_spend_cents) return bad(`Spend $${(p.min_spend_cents / 100).toFixed(2)} or more to use this code.`);
  if (p.max_spend_cents && subtotalCents > p.max_spend_cents) return bad(`This code is only valid for orders up to $${(p.max_spend_cents / 100).toFixed(2)}.`);
  const email = ctx.email?.trim().toLowerCase();
  if (p.allowed_emails?.length && email && !p.allowed_emails.map((e) => e.toLowerCase()).some((e) => e === email || (e.startsWith("*@") && email.endsWith(e.slice(1))))) return bad("That code isn't available for your email address.");
  if (p.per_user_limit && email && (p.used_by ?? []).filter((e) => e === email).length >= p.per_user_limit) return bad("You have already used this code the maximum number of times.");
  // Eligible lines (product / category restrictions and the exclude-sale-items rule).
  const lines = ctx.lines ?? [];
  const eligible = lines.filter((l) =>
    (!p.product_ids?.length || p.product_ids.includes(l.productId)) && !(p.excluded_product_ids ?? []).includes(l.productId) &&
    (!p.category_ids?.length || (l.categoryId && p.category_ids.includes(l.categoryId))) && !(l.categoryId && (p.excluded_category_ids ?? []).includes(l.categoryId)) &&
    !(p.exclude_sale && l.onSale));
  const restricted = !!(p.product_ids?.length || p.excluded_product_ids?.length || p.category_ids?.length || p.excluded_category_ids?.length || p.exclude_sale);
  if (restricted && lines.length && eligible.length === 0) return bad("This code doesn't apply to the items in your cart.");
  const base = restricted && lines.length ? eligible.reduce((s, l) => s + l.lineCents, 0) : subtotalCents;
  let discountCents = 0;
  if (p.type === "percent") discountCents = Math.round((base * p.value) / 100);
  else if (p.type === "fixed") discountCents = Math.min(p.value, base);
  else if (p.type === "fixed_product") {
    let items = eligible.reduce((s, l) => s + l.qty, 0);
    if (p.limit_items) items = Math.min(items, p.limit_items);
    discountCents = Math.min(p.value * items, base);
  }
  return { discountCents, freeShipping: p.type === "free_shipping" || p.free_shipping, info: { code: c, valid: true, message: "Code applied." } };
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
  // Merge repeated lines of the same product + option.
  const merged = new Map<string, { productId: string; option?: number; qty: number }>();
  for (const l of input.lines) {
    const key = `${l.productId}:${l.option ?? ""}`;
    const prev = merged.get(key);
    merged.set(key, { productId: l.productId, option: l.option, qty: Math.min((prev?.qty ?? 0) + l.qty, 10_000) });
  }
  const products = await loadProducts(db, [...new Set([...merged.values()].map((l) => l.productId))]);

  const lines: PricedLine[] = [];
  for (const l of merged.values()) {
    const row = products.get(l.productId);
    if (!row) continue; // unknown/unpublished products are dropped
    const p = row.data;
    // Lines saved before options existed have no option: they mean the smallest option. A named option must exist.
    const opt = l.option == null ? optionsOf(p)[0] : optionFor(p, l.option);
    if (!opt) continue;
    const unitCents = toCents(opt.price);
    lines.push({
      productId: l.productId,
      sku: p.sku,
      name: `${p.shortName ?? p.name} - ${opt.label}`,
      qty: l.qty,
      option: opt.units,
      optionLabel: opt.label,
      units: opt.units * l.qty,
      unitCents,
      lineCents: unitCents * l.qty,
      available: row.available,
      ok: true,
    });
  }
  // Stock is per product (base units), shared by every option line of that product.
  const unitsByProduct = new Map<string, number>();
  for (const l of lines) unitsByProduct.set(l.productId, (unitsByProduct.get(l.productId) ?? 0) + l.units);
  for (const l of lines) l.ok = unitsByProduct.get(l.productId)! <= l.available;
  const subtotalCents = lines.reduce((s, l) => s + l.lineCents, 0);
  const promoLines: PromoLine[] = lines.map((l) => ({ productId: l.productId, categoryId: products.get(l.productId)?.data.categoryId, onSale: !!products.get(l.productId)?.data.onSale, qty: l.qty, lineCents: l.lineCents }));
  const promo = await evaluatePromo(db, input.promo, subtotalCents, { lines: promoLines, email: input.email });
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
