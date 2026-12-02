// Client-side catalogue queries over the products already delivered by CatalogProvider (no JSON import, no server code).
import type { Category, Product, ProductFilter, SearchResult } from "@/types";
import { buildFacets, filterProducts } from "@/lib/filters";
import { categories as allCategories, leafIdsOf } from "./categories";

export function queryProducts(all: Product[], filter: ProductFilter = {}) {
  const scope = filter.category ? all.filter((p) => leafIdsOf(filter.category!).includes(p.categoryId)) : all;
  const items = filterProducts(scope, filter);
  return { items, total: items.length, facets: buildFacets(scope, filter) };
}

let cache: { products: Product[]; run: (q: string) => SearchResult[] } | null = null;
/** Typo-tolerant search. Fuse.js loads on first use so it stays out of the initial bundle. */
export async function searchProducts(products: Product[], q: string, categories: Category[] = allCategories): Promise<SearchResult[]> {
  if (!cache || cache.products !== products) {
    const { createSearch } = await import("@/lib/search");
    cache = { products, run: createSearch(products, categories) };
  }
  return cache.run(q);
}
