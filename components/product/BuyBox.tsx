"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BadgeDollarSign, Check, GitCompareArrows, Heart, ShoppingCart, Truck } from "lucide-react";
import * as m from "motion/react-m";
import { AnimatePresence } from "motion/react";
import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Stepper } from "@/components/ui/Stepper";
import { lineOption, optionsOf } from "@/lib/pricing";
import { toggleCompare, toggleWishlist } from "@/lib/store/actions";
import { useCart } from "@/lib/store/cart";
import { useCompare } from "@/lib/store/compare";
import { flyToCart, useHydrated, useUi } from "@/lib/store/ui";
import { useWishlist } from "@/lib/store/wishlist";
import { cn, labelsPer, money } from "@/lib/utils";
import type { Product, SiteConfig } from "@/types";
import { PriceBlock } from "./PriceBlock";
import { QuantityTierSelector } from "./QuantityTierSelector";

export function BuyBox(props: { product: Product; site: SiteConfig }) {
  return (
    <Suspense fallback={<BuyBoxInner {...props} initialOption={props.product.tiers[0].minQty} />}>
      <QtyFromUrl {...props} />
    </Suspense>
  );
}

/** ?option= (or the older ?qty=) preselects an option by its size, e.g. ?option=500 for "500 Sheets". */
function QtyFromUrl(props: { product: Product; site: SiteConfig }) {
  const sp = useSearchParams();
  const wanted = Number(sp.get("option") ?? sp.get("qty"));
  const initial = lineOption(props.product, Number.isFinite(wanted) ? wanted : undefined).units;
  return <BuyBoxInner key={initial} {...props} initialOption={initial} />;
}

/**
 * Same sequence as the live store: choose the option ("Sheet Quantity: 500 Sheets"), see its price,
 * set the quantity, Add to Cart - with per-label prices and savings shown on every option.
 */
function BuyBoxInner({ product: p, site, initialOption }: { product: Product; site: SiteConfig; initialOption: number }) {
  const [optionUnits, setOptionUnits] = useState(initialOption);
  const [qty, setQty] = useState(1);
  const option = lineOption(p, optionUnits);
  const [added, setAdded] = useState(false);
  const [barVisible, setBarVisible] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const add = useCart((s) => s.add);
  const setCartOpen = useUi((s) => s.setCartOpen);
  const hydrated = useHydrated();
  const saved = useWishlist((s) => s.ids.includes(p.id));
  const comparing = useCompare((s) => s.ids.includes(p.id));
  // Live availability from the server (stock changes constantly, so it is never baked into the static page).
  const [avail, setAvail] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/stock?ids=${p.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => alive && setAvail(typeof d[p.id] === "number" ? d[p.id] : null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [p.id]);
  // Stock is in base units (sheets, cases ...), shared by every option of this product already in the cart.
  const inCart = useCart((s) => s.lines.filter((l) => l.productId === p.id).reduce((n, l) => n + lineOption(p, l.option).units * l.qty, 0));
  const tooMany = avail !== null && option.units * qty + inCart > avail;

  const addToCart = (from: HTMLElement | null) => {
    add(p.id, qty, option.units);
    setAdded(true);
    flyToCart(from);
    setTimeout(() => setCartOpen(true), 450);
    setTimeout(() => setAdded(false), 1600);
  };

  // Sticky bar: always below lg; on desktop once the buy button scrolls out of view.
  useEffect(() => {
    const el = btnRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setBarVisible(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    document.body.dataset.stickybar = "1";
    return () => {
      delete document.body.dataset.stickybar;
    };
  }, []);

  return (
    <div>
      <div className="border-t border-dashed border-line pt-6">
        <p id="option-label" className="mb-3 text-sm font-semibold text-navy-900">
          {p.optionName}{" "}
          <span className="font-normal text-ink-600">
            ({labelsPer(p)})
          </span>
        </p>
        <QuantityTierSelector
          tiers={p.tiers}
          value={optionUnits}
          onChange={setOptionUnits}
          labelsPerUnit={p.labelsPerUnit}
          labelledBy="option-label"
        />
      </div>

      <div className="mt-6">
        <PriceBlock product={p} option={option} qty={qty} onChooseOption={setOptionUnits} />
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div>
          <p className="mb-1.5 text-sm font-medium text-navy-900">Quantity</p>
          <Stepper value={qty} onChange={setQty} max={99} label={`Quantity of ${option.label}`} />
        </div>
        <Button ref={btnRef} onClick={(e) => addToCart(e.currentTarget)} disabled={tooMany} className="min-w-[180px] max-w-full flex-1 overflow-hidden" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {added ? (
              <m.span key="ok" className="flex items-center gap-2" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <Check aria-hidden className="size-5" strokeWidth={3} /> Added
              </m.span>
            ) : (
              <m.span key="add" className="flex items-center gap-2" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                <ShoppingCart aria-hidden className="size-5" /> Add to cart
              </m.span>
            )}
          </AnimatePresence>
        </Button>
        <button
          type="button"
          aria-pressed={hydrated && saved}
          aria-label={hydrated && saved ? "Remove from wishlist" : "Save to wishlist"}
          onClick={() => toggleWishlist(p.id, p.shortName)}
          className="flex size-12 items-center justify-center rounded-[10px] border border-line bg-white text-ink-600 hover:bg-navy-50 hover:text-navy-900"
        >
          <Heart aria-hidden className={cn("size-5", hydrated && saved && "fill-action-500 text-action-500")} />
        </button>
        <button
          type="button"
          aria-pressed={hydrated && comparing}
          aria-label={hydrated && comparing ? "Remove from compare" : "Add to compare"}
          onClick={() => toggleCompare(p.id, p.shortName)}
          className={cn(
            "flex size-12 items-center justify-center rounded-[10px] border bg-white hover:bg-navy-50",
            hydrated && comparing ? "border-navy-700 text-navy-700" : "border-line text-ink-600",
          )}
        >
          <GitCompareArrows aria-hidden className="size-5" />
        </button>
      </div>

      {avail !== null && (
        <p role="status" className={cn("mt-3 text-sm font-medium", avail === 0 ? "text-danger" : tooMany || avail < (optionsOf(p).at(-1)?.units ?? 0) ? "text-action-600" : "text-teal-600")}>
          {avail === 0
            ? "Sold out"
            : tooMany
              ? `Only ${avail.toLocaleString("en-US")} ${p.unitName}s available${inCart ? ` (${inCart.toLocaleString("en-US")} already in your cart)` : ""} - lower the quantity`
              : avail < (optionsOf(p).at(-1)?.units ?? 0)
                ? `Only ${avail.toLocaleString("en-US")} ${p.unitName}s left in stock`
                : "In stock - ships from Charlotte, NC"}
        </p>
      )}

      <ul className="mt-6 space-y-2.5 rounded-[12px] bg-bg p-4 text-sm">
        <li className="flex items-center gap-2.5 font-medium text-navy-900">
          <Truck aria-hidden className="size-4 text-teal-600" />
          {site.shippingLabel} - ships from Charlotte, NC
        </li>
        <li className="flex items-center gap-2.5">
          <BadgeDollarSign aria-hidden className="size-4 text-teal-600" />
          <span>
            Seen it cheaper?{" "}
            <Link href="/about#price-beat" className="font-semibold text-navy-700 underline-offset-2 hover:underline">
              Our Price Beat Promise
            </Link>
          </span>
        </li>
      </ul>

      {/* Sticky buy bar */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 shadow-[0_-8px_24px_rgba(11,31,58,0.08)] backdrop-blur transition-[transform,visibility] duration-200",
          barVisible ? "translate-y-0" : "lg:invisible lg:translate-y-full",
        )}
      >
        <div className="container-x flex h-[72px] items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-navy-900">{p.shortName}</p>
            <p className="text-sm text-ink-600 tabular-nums">
              {qty} × {option.label} · <span className="font-bold text-navy-900">{money(option.price * qty)}</span>
            </p>
          </div>
          <Button size="sm" disabled={tooMany} onClick={(e) => addToCart(e.currentTarget)}>
            {added ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <ShoppingCart aria-hidden className="size-4" />}
            {added ? "Added" : "Add to cart"}
          </Button>
        </div>
      </div>
    </div>
  );
}
