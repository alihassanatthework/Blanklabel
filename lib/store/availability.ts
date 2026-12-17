"use client";

import { useEffect, useState } from "react";

/**
 * Live stock for product cards. Many cards on one page share a single /api/stock request.
 * `null` means "not known yet or unavailable", and never blocks buying: the cart and checkout check stock again.
 */
const TTL_MS = 30_000;
const cache = new Map<string, { at: number; n: number | null }>();
const waiting = new Map<string, Set<(n: number | null) => void>>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const batch = [...waiting.entries()];
  waiting.clear();
  for (let i = 0; i < batch.length; i += 100) {
    const chunk = batch.slice(i, i + 100);
    let data: Record<string, number> = {};
    try {
      const res = await fetch(`/api/stock?ids=${chunk.map(([id]) => encodeURIComponent(id)).join(",")}`, { cache: "no-store" });
      if (res.ok) data = await res.json();
    } catch {
      /* leave unknown */
    }
    for (const [id, listeners] of chunk) {
      const n = typeof data[id] === "number" ? data[id] : null;
      cache.set(id, { at: Date.now(), n });
      listeners.forEach((fn) => fn(n));
    }
  }
}

export function useAvailability(id: string): number | null {
  const [n, setN] = useState<number | null>(() => {
    const c = cache.get(id);
    return c && Date.now() - c.at < TTL_MS ? c.n : null;
  });
  useEffect(() => {
    const c = cache.get(id);
    if (c && Date.now() - c.at < TTL_MS) {
      setN(c.n);
      return;
    }
    const set = waiting.get(id) ?? new Set();
    set.add(setN);
    waiting.set(id, set);
    timer ??= setTimeout(flush, 40);
    return () => {
      waiting.get(id)?.delete(setN);
    };
  }, [id]);
  return n;
}
