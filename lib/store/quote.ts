"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "./cart";

export interface ServerQuote {
  lines: { productId: string; qty: number; option?: number; units: number; unitCents: number; lineCents: number; available: number; ok: boolean }[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  taxRate: number;
  promo: { code: string; valid: boolean; message: string } | null;
  stockOk: boolean;
}

export async function fetchQuote(body: {
  lines: { productId: string; qty: number; option?: number }[];
  promo?: string | null;
  delivery?: "ground" | "expedited";
  state?: string | null;
}, signal?: AbortSignal): Promise<ServerQuote> {
  const res = await fetch("/api/checkout", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ delivery: "ground", ...body }),
    signal,
  });
  if (!res.ok) throw new Error("quote failed");
  return res.json();
}

/** The server's authoritative totals for the current cart (prices, discount, shipping, tax, stock). Debounced; local cart shows meanwhile. */
export function useServerQuote(opts: { delivery?: "ground" | "expedited"; state?: string | null; promoOverride?: string | null } = {}) {
  const lines = useCart((s) => s.lines);
  const storedPromo = useCart((s) => s.promo);
  const promo = opts.promoOverride === undefined ? storedPromo : opts.promoOverride;
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [error, setError] = useState(false);
  const key = JSON.stringify([lines, promo, opts.delivery, opts.state]);
  const seq = useRef(0);

  useEffect(() => {
    if (lines.length === 0) {
      setQuote(null);
      return;
    }
    const ctl = new AbortController();
    const mine = ++seq.current;
    const t = setTimeout(() => {
      fetchQuote({ lines, promo, delivery: opts.delivery, state: opts.state }, ctl.signal)
        .then((q) => {
          if (mine === seq.current) {
            setQuote(q);
            setError(false);
          }
        })
        .catch((e) => {
          if (e?.name !== "AbortError") setError(true);
        });
    }, 200);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { quote, error };
}
