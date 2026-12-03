"use client";

import { Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { field } from "./ui";

export interface SearchItem {
  id: string;
  /** Lower-cased text the query is matched against (SKU, name, category, status...). */
  text: string;
  status: string;
  node: React.ReactNode;
}

const STATUSES = ["all", "published", "draft", "archived"] as const;

/** Instant search over the admin product list. Every word must match (SKU, name, category, printer...). */
export function ProductSearch({ items }: { items: SearchItem[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const q = useDeferredValue(query);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((it) => (status === "all" || it.status === status) && words.every((w) => it.text.includes(w)));

  return (
    <>
      <div className="sticky top-0 z-10 -mx-1 mb-3 flex flex-wrap items-center gap-2 bg-bg px-1 py-2">
        <label className="relative min-w-0 flex-1 basis-64">
          <span className="sr-only">Search products</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search by SKU, name, size, material or printer"
            className={`${field} w-full pl-9`}
            autoComplete="off"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])} className={field} aria-label="Filter by status">
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All statuses" : s}
            </option>
          ))}
        </select>
        <p className="text-sm text-ink-600 tabular-nums" role="status">
          {shown.length} of {items.length}
        </p>
      </div>
      <div className="space-y-3">
        {shown.map((it) => (
          <div key={it.id}>{it.node}</div>
        ))}
        {shown.length === 0 && <p className="rounded-[14px] border border-line bg-white p-6 text-center text-ink-600">No products match &ldquo;{query}&rdquo;.</p>}
      </div>
    </>
  );
}
