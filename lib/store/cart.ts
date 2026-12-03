"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { OrderLine } from "@/types";

/** A cart line is one product in one option ("500 Sheets"), like a WooCommerce variation. */
export const sameLine = (a: Pick<OrderLine, "productId" | "option">, b: Pick<OrderLine, "productId" | "option">) =>
  a.productId === b.productId && (a.option ?? null) === (b.option ?? null);

/** Stable key for a cart line (product + option). */
export const lineKey = (l: Pick<OrderLine, "productId" | "option">) => `${l.productId}:${l.option ?? ""}`;

// Sheet products used to be sold in packs of 100 sheets; their lines become the "100 Sheets" option.
const LEGACY_SHEET_PACK = /^p-(int|sl)-/;

interface CartState {
  lines: OrderLine[];
  promo: string | null;
  /** Bumped whenever items change - drives the header badge pop. */
  version: number;
  add: (productId: string, qty: number, option?: number) => void;
  setQty: (productId: string, option: number | undefined, qty: number) => void;
  remove: (productId: string, option?: number) => { line: OrderLine; index: number } | null;
  restore: (line: OrderLine, index: number) => void;
  addMany: (lines: OrderLine[]) => void;
  clear: () => void;
  setPromo: (code: string | null) => void;
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      promo: null,
      version: 0,
      add: (productId, qty, option) =>
        set((s) => {
          const key = { productId, option };
          const existing = s.lines.find((l) => sameLine(l, key));
          const lines = existing
            ? s.lines.map((l) => (sameLine(l, key) ? { ...l, qty: l.qty + qty } : l))
            : [...s.lines, { productId, qty, option }];
          return { lines, version: s.version + 1 };
        }),
      setQty: (productId, option, qty) =>
        set((s) => ({
          lines: s.lines.map((l) => (sameLine(l, { productId, option }) ? { ...l, qty: Math.max(1, qty) } : l)),
          version: s.version + 1,
        })),
      remove: (productId, option) => {
        const index = get().lines.findIndex((l) => sameLine(l, { productId, option }));
        if (index < 0) return null;
        const line = get().lines[index];
        set((s) => ({ lines: s.lines.filter((_, i) => i !== index), version: s.version + 1 }));
        return { line, index };
      },
      restore: (line, index) =>
        set((s) => {
          if (s.lines.some((l) => sameLine(l, line))) return s;
          const lines = [...s.lines];
          lines.splice(index, 0, line);
          return { lines, version: s.version + 1 };
        }),
      addMany: (incoming) =>
        set((s) => {
          const lines = [...s.lines];
          for (const l of incoming) {
            const i = lines.findIndex((x) => sameLine(x, l));
            if (i >= 0) lines[i] = { ...lines[i], qty: lines[i].qty + l.qty };
            else lines.push({ ...l });
          }
          return { lines, version: s.version + 1 };
        }),
      clear: () => set((s) => ({ lines: [], promo: null, version: s.version + 1 })),
      setPromo: (promo) => set({ promo }),
    }),
    {
      name: "bl-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines, promo: s.promo }),
      // v0 lines had no option: sheet packs of 100 -> "100 Sheets"; everything else -> the 1-unit option.
      migrate: (state, from) => {
        const s = (state ?? {}) as { lines?: OrderLine[]; promo?: string | null };
        if (from < 1)
          s.lines = (s.lines ?? []).map((l) => (l.option ? l : { ...l, option: LEGACY_SHEET_PACK.test(l.productId) ? 100 : 1 }));
        return s as CartState;
      },
    },
  ),
);
