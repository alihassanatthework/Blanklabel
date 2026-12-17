"use client";

import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { lineOption } from "@/lib/pricing";
import { useAvailability } from "@/lib/store/availability";
import { useCart } from "@/lib/store/cart";
import { useUi } from "@/lib/store/ui";
import type { Product } from "@/types";

/**
 * "Add" on product cards and the compare table. Adds the smallest option, like the old button did, but checks
 * live stock first so it agrees with the product page (which says "Sold out" when nothing is available).
 */
export function QuickAddButton({ product: p, className, hideTextOnPhone }: { product: Product; className?: string; hideTextOnPhone?: boolean }) {
  const add = useCart((s) => s.add);
  const setCartOpen = useUi((s) => s.setCartOpen);
  const avail = useAvailability(p.id);
  const need = lineOption(p, p.tiers[0].minQty).units;
  const inCart = useCart((s) => s.lines.filter((l) => l.productId === p.id).reduce((n, l) => n + lineOption(p, l.option).units * l.qty, 0));
  const soldOut = avail !== null && avail < need;
  const maxed = !soldOut && avail !== null && need + inCart > avail;

  return (
    <Button
      size="sm"
      disabled={soldOut || maxed}
      onClick={() => {
        add(p.id, 1, p.tiers[0].minQty);
        setCartOpen(true);
      }}
      className={className}
      aria-label={soldOut ? `${p.shortName} is sold out` : maxed ? `All available ${p.shortName} is already in your cart` : `Add ${p.shortName} to cart`}
    >
      <ShoppingCart aria-hidden className="size-4" />
      <span className={hideTextOnPhone ? "sr-only sm:not-sr-only" : ""}>{soldOut ? "Sold out" : maxed ? "In cart" : "Add"}</span>
    </Button>
  );
}
