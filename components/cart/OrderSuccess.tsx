"use client";

import { useSearchParams } from "next/navigation";
import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SuccessCheck } from "@/components/forms/FormSuccess";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useCart } from "@/lib/store/cart";
import { money } from "@/lib/utils";

interface OrderView {
  number: string;
  status: string;
  paymentStatus: string;
  email: string;
  lines: { productId: string; name: string; qty: number; lineCents: number }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

/** Reads the real order. The order only becomes "paid" from the payment webhook, so this page polls briefly after the redirect. */
export function OrderSuccess() {
  const sp = useSearchParams();
  const number = sp.get("order");
  const token = sp.get("token");
  const redirectStatus = sp.get("redirect_status");
  const clear = useCart((s) => s.clear);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [missing, setMissing] = useState(false);
  const [waited, setWaited] = useState(false);
  const cleared = useRef(false);

  useEffect(() => {
    if (!number || !token) {
      setMissing(true);
      return;
    }
    let alive = true;
    let tries = 0;
    const tick = async () => {
      const res = await fetch(`/api/orders/lookup?order=${encodeURIComponent(number)}&token=${encodeURIComponent(token)}`, { cache: "no-store" });
      if (!alive) return;
      if (!res.ok) return setMissing(true);
      const o: OrderView = await res.json();
      setOrder(o);
      if (o.paymentStatus === "pending" && redirectStatus !== "failed" && ++tries < 15) setTimeout(tick, 2000);
      else if (o.paymentStatus === "pending") setWaited(true);
    };
    tick();
    return () => {
      alive = false;
    };
  }, [number, token, redirectStatus]);

  const paid = order && order.paymentStatus !== "pending" && order.paymentStatus !== "failed";
  useEffect(() => {
    if (paid && !cleared.current) {
      cleared.current = true;
      clear();
    }
  }, [paid, clear]);

  if (missing)
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-h2">We couldn&apos;t find that order</h1>
        <p className="mt-3 text-ink-600">Check the link in your confirmation email, or contact us with your order number.</p>
        <ButtonLink href="/contact" className="mt-6">Contact us</ButtonLink>
      </Card>
    );
  if (!order)
    return (
      <Card className="mx-auto flex max-w-xl items-center justify-center gap-3 p-10" role="status">
        <Loader2 aria-hidden className="size-5 animate-spin text-navy-700" /> Loading your order...
      </Card>
    );

  const failed = order.paymentStatus === "failed" || order.status === "cancelled";
  const review = order.status === "needs_review" || order.paymentStatus === "refunded";

  return (
    <Card className="mx-auto max-w-xl p-6 text-center sm:p-10">
      {failed ? (
        <TriangleAlert aria-hidden className="mx-auto size-14 text-danger" />
      ) : paid ? (
        <div className="flex justify-center">
          <SuccessCheck className="size-16" />
        </div>
      ) : (
        <Loader2 aria-hidden className="mx-auto size-12 animate-spin text-navy-700" />
      )}
      <h1 className="text-h2 mt-5">
        {failed ? "This order was not completed" : review ? "There was a problem with your order" : paid ? "Thank you - your order is confirmed" : "Confirming your payment..."}
      </h1>
      <p className="mt-3 text-lg text-ink-600">
        Order number <strong className="text-navy-900 tabular-nums">{order.number}</strong>
      </p>
      {failed && <p className="mt-2 text-ink-600">No payment was taken. Your items were released; you can return to your cart and try again.</p>}
      {review && <p className="mt-2 text-ink-600">An item sold out before your payment finished. Any payment taken is being refunded. We&apos;ll email you.</p>}
      {!paid && !failed && (
        <p role="status" className="mt-2 text-ink-600">
          {waited ? "Your payment is still being confirmed. You'll get an email as soon as it clears; there's no need to pay again." : "This usually takes a few seconds."}
        </p>
      )}
      {paid && !review && <p className="mt-2 text-ink-600">A confirmation email is on its way to {order.email}.</p>}

      <ul className="mt-6 space-y-2 rounded-[12px] bg-bg p-4 text-left text-sm">
        {order.lines.map((l) => (
          <li key={l.productId} className="flex justify-between gap-3">
            <span>
              {l.qty} × {l.name}
            </span>
            <span className="tabular-nums">{money(l.lineCents / 100)}</span>
          </li>
        ))}
        {order.discountCents > 0 && (
          <li className="flex justify-between text-teal-600">
            <span>Discount</span>
            <span className="tabular-nums">-{money(order.discountCents / 100)}</span>
          </li>
        )}
        <li className="flex justify-between">
          <span>Shipping</span>
          <span className="tabular-nums">{order.shippingCents ? money(order.shippingCents / 100) : "Free"}</span>
        </li>
        {order.taxCents > 0 && (
          <li className="flex justify-between">
            <span>Sales tax</span>
            <span className="tabular-nums">{money(order.taxCents / 100)}</span>
          </li>
        )}
        <li className="flex justify-between border-t border-line pt-2 font-semibold text-navy-900">
          <span>Total</span>
          <span className="tabular-nums">{money(order.totalCents / 100)}</span>
        </li>
      </ul>

      {paid && !failed && (
        <div className="mt-8 rounded-[16px] border border-navy-700/20 bg-navy-50 p-5 text-left">
          <p className="flex items-center gap-2 font-semibold text-navy-900">
            <RefreshCw aria-hidden className="size-4 text-navy-700" />
            Create an account to reorder in one click
          </p>
          <p className="mt-1 text-sm text-ink-600">Use the same email and see this order, tracking and reorder it with a single button.</p>
          <ButtonLink href={`/register?email=${encodeURIComponent(order.email)}`} className="mt-4" size="sm">
            Create account
          </ButtonLink>
        </div>
      )}
      <div className="mt-6 flex flex-col items-center gap-3">
        <ButtonLink href="/shop" variant="secondary">
          Continue shopping
        </ButtonLink>
      </div>
    </Card>
  );
}
