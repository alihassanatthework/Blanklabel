"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import * as m from "motion/react-m";
import { AnimatePresence } from "motion/react";
import { Suspense, useMemo, useRef, useState } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/Button";
import { SelectControl } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { useCatalog } from "@/components/layout/CatalogProvider";
import { queryProducts } from "@/lib/data/client";
import { SORT_OPTIONS, activeFilterCount, filterFromParams, filterToParams } from "@/lib/filters";
import { cn } from "@/lib/utils";
import type { Facet, Product, ProductFilter, SortKey } from "@/types";
import { ActiveFilters } from "./ActiveFilters";
import { EmptyState } from "./EmptyState";
import { FilterPanel } from "./FilterPanel";

const PAGE = 12;

interface Result {
  items: Product[];
  total: number;
  facets: Facet[];
}

/** Listing with client-side filters synced to the URL (shareable). `initial` = unfiltered result for first paint. */
export function ProductListing(props: { categoryId?: string; initial: Result }) {
  return (
    <Suspense fallback={<ListingView {...props} filter={{}} result={props.initial} page={1} />}>
      <UrlListing {...props} />
    </Suspense>
  );
}

function UrlListing({ categoryId, initial }: { categoryId?: string; initial: Result }) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = sp.toString();
  const filter = useMemo(() => filterFromParams(new URLSearchParams(key)), [key]);
  const page = Math.max(1, Number(new URLSearchParams(key).get("page")) || 1);
  const { products } = useCatalog();
  const result = useMemo<Result>(() => queryProducts(products, { ...filter, category: categoryId }), [products, filter, categoryId]);

  const update = (f: ProductFilter, nextPage?: number) => {
    const params = filterToParams(f, { page: nextPage && nextPage > 1 ? String(nextPage) : undefined });
    const qs = params.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    // Page changes are real history entries (Back works); filter changes replace.
    if (nextPage) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  };

  return <ListingView categoryId={categoryId} initial={initial} filter={filter} result={result} page={page} onChange={update} />;
}

function ListingView({
  filter,
  result,
  page,
  onChange,
}: {
  categoryId?: string;
  initial: Result;
  filter: ProductFilter;
  result: Result;
  page: number;
  onChange?: (f: ProductFilter, page?: number) => void;
}) {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sheetOpen, setSheetOpen] = useState(false);
  const change = (f: ProductFilter) => onChange?.(f);
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE));
  const current = Math.min(page, totalPages);
  const shown = result.items.slice((current - 1) * PAGE, current * PAGE);
  const listTop = useRef<HTMLDivElement>(null);
  const goTo = (n: number) => {
    onChange?.(filter, n);
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const active = activeFilterCount(filter);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside aria-label="Filters" className="hidden lg:block">
        <div className="sticky top-[100px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[16px] border border-line bg-white px-4 py-2 shadow-sm">
          <div className="flex items-center justify-between border-b border-line py-3">
            <h2 className="text-h4">Filters</h2>
            {active > 0 && (
              <button type="button" onClick={() => change({ sort: filter.sort })} className="text-sm font-semibold text-navy-700 hover:underline">
                Clear all
              </button>
            )}
          </div>
          <FilterPanel facets={result.facets} value={filter} onChange={change} idPrefix="side" />
        </div>
      </aside>

      <div ref={listTop} className="min-w-0 scroll-mt-32">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-ink-600" aria-live="polite">
            <strong className="text-navy-900">{result.total}</strong> product{result.total === 1 ? "" : "s"}
          </p>
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="secondary" size="sm" className="shrink-0 lg:hidden" onClick={() => setSheetOpen(true)}>
              <SlidersHorizontal aria-hidden className="size-4" />
              Filters{active > 0 && ` (${active})`}
            </Button>
            <label htmlFor="sort" className="sr-only">
              Sort by
            </label>
            <div className="w-[168px] min-w-0 shrink sm:w-[210px]">
              <SelectControl
                id="sort"
                value={filter.sort ?? "best"}
                onChange={(e) => change({ ...filter, sort: e.target.value as SortKey })}
                options={SORT_OPTIONS}
                className="h-10 w-full min-w-0 text-sm"
              />
            </div>
            <div className="hidden rounded-[10px] border border-line bg-white p-0.5 sm:flex" role="group" aria-label="Layout">
              {(["grid", "list"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-label={`${v === "grid" ? "Grid" : "List"} view`}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn("flex size-9 items-center justify-center rounded-[8px]", view === v ? "bg-navy-700 text-white" : "text-ink-600 hover:bg-navy-50")}
                >
                  {v === "grid" ? <LayoutGrid aria-hidden className="size-4" /> : <List aria-hidden className="size-4" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-5">
          <ActiveFilters value={filter} onChange={change} />
        </div>

        <h2 className="sr-only">Products</h2>
        {result.total === 0 ? (
          <EmptyState onClear={() => change({ sort: filter.sort })} />
        ) : (
          <>
            <m.ul layout className={cn("grid gap-5", view === "grid" ? "sm:grid-cols-2 xl:grid-cols-3" : "grid-cols-1")}>
              <AnimatePresence mode="popLayout" initial={false}>
                {shown.map((p) => (
                  <m.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1, transition: { duration: 0.2 } }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
                  >
                    <ProductCard product={p} variant={view} />
                  </m.li>
                ))}
              </AnimatePresence>
            </m.ul>
            <Pagination current={current} totalPages={totalPages} total={result.total} from={(current - 1) * PAGE + 1} to={(current - 1) * PAGE + shown.length} onGo={goTo} />
          </>
        )}
      </div>

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        side="bottom"
        title="Filters"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => change({ sort: filter.sort })}>
              Clear all
            </Button>
            <Button className="flex-1" onClick={() => setSheetOpen(false)}>
              Show {result.total} result{result.total === 1 ? "" : "s"}
            </Button>
          </div>
        }
      >
        <div className="px-5">
          <FilterPanel facets={result.facets} value={filter} onChange={change} idPrefix="sheet" />
        </div>
      </Sheet>
    </div>
  );
}

function pageList(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((n) => set.add(n));
  if (current >= total - 2) [total - 1, total - 2, total - 3].forEach((n) => set.add(n));
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

function Pagination({ current, totalPages, total, from, to, onGo }: { current: number; totalPages: number; total: number; from: number; to: number; onGo: (n: number) => void }) {
  if (totalPages <= 1) return null;
  const btn = "flex size-10 items-center justify-center rounded-[10px] border text-sm font-semibold transition-colors";
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-col items-center gap-3">
      <p className="text-sm text-ink-600">
        Showing {from}-{to} of {total}
      </p>
      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        <li>
          <button type="button" aria-label="Previous page" disabled={current === 1} onClick={() => onGo(current - 1)} className={cn(btn, "border-line bg-white text-navy-900 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-40")}>
            <ChevronLeft aria-hidden className="size-4" />
          </button>
        </li>
        {pageList(current, totalPages).map((n, i) =>
          n === "gap" ? (
            <li key={`gap-${i}`} aria-hidden className="flex size-10 items-center justify-center text-ink-600">
              …
            </li>
          ) : (
            <li key={n}>
              <button
                type="button"
                aria-label={`Page ${n}`}
                aria-current={n === current ? "page" : undefined}
                onClick={() => n !== current && onGo(n)}
                className={cn(btn, n === current ? "border-navy-700 bg-navy-700 text-white" : "border-line bg-white text-navy-900 hover:bg-navy-50")}
              >
                {n}
              </button>
            </li>
          ),
        )}
        <li>
          <button type="button" aria-label="Next page" disabled={current === totalPages} onClick={() => onGo(current + 1)} className={cn(btn, "border-line bg-white text-navy-900 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-40")}>
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
