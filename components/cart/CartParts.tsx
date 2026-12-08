"use client";

import Link from "next/link";
import { AlertTriangle, Check, Tag, Trash2, Truck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { useCatalog } from "@/components/layout/CatalogProvider";
import { ProductVisual, visualProps } from "@/components/product/ProductVisual";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Button } from "@/components/ui/Button";
import { Stepper } from "@/components/ui/Stepper";
import { cartTotals, lineOption, linePrice, optionPerLabel } from "@/lib/pricing";
import { lineKey, useCart } from "@/lib/store/cart";
import { fetchQuote, useServerQuote } from "@/lib/store/quote";
import { cn, money, perLabelMoney } from "@/lib/utils";
import type { OrderLine, Product } from "@/types";

export function useCartLines() {
  const { byId } = useCatalog();
  const lines = useCart((s) => s.lines);
  return lines
    .map((l) => ({ ...l, product: byId(l.productId) }))
    .filter((l): l is OrderLine & { product: Product } => !!l.product);
}

export type StockInfo = { available: number; ok: boolean };

/**
 * Totals shown to the customer. The cart renders instantly from local tier pricing, then the server's authoritative quote
 * (prices, promo, shipping, tax, stock) replaces it. The server recalculates everything again at checkout.
 */
export function useCartTotals(opts: { delivery?: "ground" | "expedited"; state?: string | null } = {}) {
  const lines = useCartLines();
  const setPromo = useCart((s) => s.setPromo);
  const { quote, error } = useServerQuote(opts);
  const local = cartTotals(lines, 0, 0);
  const promoBad = quote?.promo && !quote.promo.valid ? quote.promo : null;
  useEffect(() => {
    if (promoBad) {
      setPromo(null);
      toast.error(`${promoBad.code}: ${promoBad.message}`);
    }
  }, [promoBad, setPromo]);
  // Keyed by line (product + option); availability is in the product's base unit (sheets, cases, ...).
  const stock: Record<string, StockInfo> = Object.fromEntries((quote?.lines ?? []).map((l) => [lineKey(l), { available: l.available, ok: l.ok }]));
  return {
    lines,
    promo: quote?.promo?.valid ? quote.promo.code : null,
    subtotal: quote ? quote.subtotalCents / 100 : local.subtotal,
    discount: quote ? quote.discountCents / 100 : 0,
    shipping: quote ? quote.shippingCents / 100 : 0,
    tax: quote ? quote.taxCents / 100 : 0,
    taxKnown: !!quote && quote.taxRate > 0,
    total: quote ? quote.totalCents / 100 : local.total,
    stock,
    stockOk: quote ? quote.stockOk : true,
    ready: !!quote,
    error,
  };
}

export function CartLine({ line, compact, stock }: { line: OrderLine & { product: Product }; compact?: boolean; stock?: StockInfo }) {
  const { setQty, remove, restore } = useCart();
  const p = line.product;
  const option = lineOption(p, line.option);
  return (
    <li className="flex gap-3 py-4">
      <Link href={`/product/${p.slug}`} className="w-20 shrink-0 self-start rounded-[10px] border border-line bg-bg p-1.5">
        <ProductVisual {...visualProps(p)} size="sm" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/product/${p.slug}`} className="text-[15px] leading-snug font-semibold text-navy-900 hover:text-navy-700">
            {compact ? p.shortName : p.name}
          </Link>
          <button
            type="button"
            aria-label={`Remove ${p.shortName}, ${option.label}`}
            onClick={() => {
              const removed = remove(p.id, line.option);
              if (removed)
                toast("Removed from cart", {
                  description: p.shortName,
                  duration: 5000,
                  action: { label: "Undo", onClick: () => restore(removed.line, removed.index) },
                });
            }}
            className="-mt-1 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-full text-ink-600 hover:bg-navy-50 hover:text-danger"
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        </div>
        <p className="mt-0.5 text-[13px] text-ink-600">
          {/* Option shown with the live store's wording, e.g. "Sheet Quantity: 500 Sheets" */}
          <span className="font-medium text-ink-900">
            {p.optionName}: {option.label}
          </span>{" "}
          · {money(option.price)} each · <span className="tabular-nums">{perLabelMoney(optionPerLabel(p, option))}</span> / label
        </p>
        {stock && !stock.ok && (
          <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-danger">
            <AlertTriangle aria-hidden className="size-3.5" />
            {stock.available > 0
              ? `Only ${stock.available.toLocaleString("en-US")} ${p.unitName}s in stock - lower the quantity`
              : "Sold out - remove to continue"}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <Stepper size="sm" value={line.qty} onChange={(v) => setQty(p.id, line.option, v)} label={`Quantity of ${p.shortName}, ${option.label}`} />
          <AnimatedNumber value={linePrice(p, line.qty, line.option)} format={money} className="text-[15px] font-semibold text-navy-900" />
        </div>
      </div>
    </li>
  );
}

export function FreeShippingNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 rounded-[10px] bg-teal-600/10 px-3 py-2.5 text-sm font-medium text-teal-600", className)}>
      <Truck aria-hidden className="size-4 shrink-0" />
      You&apos;ve unlocked free US shipping.
    </p>
  );
}

export function PromoCode() {
  const { promo, setPromo } = useCart();
  const lines = useCart((s) => s.lines);
  const { discount } = useCartTotals();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (promo)
    return (
      <div className="flex items-center justify-between rounded-[10px] border border-teal-600/30 bg-teal-600/5 px-3 py-2 text-sm">
        <span className="flex items-center gap-2 font-semibold text-teal-600">
          <Check aria-hidden className="size-4" />
          {promo} applied{discount > 0 ? ` - ${money(discount)} off` : ""}
        </span>
        <button type="button" onClick={() => setPromo(null)} aria-label="Remove promo code" className="flex size-8 items-center justify-center rounded-full text-ink-600 hover:bg-white">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase();
        if (!c) return;
        setBusy(true);
        try {
          // The server decides whether a code is valid (limits, expiry, minimum spend); codes are never shipped to the browser.
          const q = await fetchQuote({ lines, promo: c });
          if (q.promo?.valid) {
            setPromo(c);
            setError(null);
            setCode("");
            toast.success(`${c} applied`);
          } else setError(q.promo?.message ?? "That code isn't valid.");
        } catch {
          setError("Couldn't check that code. Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="promo" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
        <Tag aria-hidden className="size-3.5" /> Promo code
      </label>
      <div className="flex gap-2">
        <input
          id="promo"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "promo-error" : undefined}
          className="h-10 min-w-0 flex-1 rounded-[10px] border border-line px-3 text-sm uppercase focus:border-navy-700 focus:outline-none aria-[invalid=true]:border-danger"
        />
        <Button type="submit" variant="secondary" size="sm" disabled={busy}>
          {busy ? "Checking" : "Apply"}
        </Button>
      </div>
      {error && (
        <p id="promo-error" role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

export function OrderSummaryRows({
  subtotal,
  discount,
  shipping,
  total,
  promo,
  tax = 0,
  taxKnown = false,
}: {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  promo: string | null;
  tax?: number;
  taxKnown?: boolean;
}) {
  return (
    <dl className="space-y-2 text-[15px]">
      <div className="flex justify-between">
        <dt className="text-ink-600">Subtotal</dt>
        <dd className="tabular-nums">
          <AnimatedNumber value={subtotal} format={money} />
        </dd>
      </div>
      {discount > 0 && (
        <div className="flex justify-between text-teal-600">
          <dt>Discount ({promo})</dt>
          <dd className="tabular-nums">
            -<AnimatedNumber value={discount} format={money} />
          </dd>
        </div>
      )}
      <div className="flex justify-between">
        <dt className="text-ink-600">Shipping</dt>
        <dd className="font-medium text-teal-600">{shipping === 0 ? "Free" : money(shipping)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-ink-600">Sales tax</dt>
        <dd className={taxKnown ? "tabular-nums" : "text-ink-600"}>{taxKnown ? money(tax) : "Calculated at checkout"}</dd>
      </div>
      <div className="flex justify-between border-t border-line pt-3 text-lg font-bold text-navy-900">
        <dt>Total</dt>
        <dd className="tabular-nums">
          <AnimatedNumber value={total} format={money} />
        </dd>
      </div>
    </dl>
  );
}
