// Server data access API. Catalogue, pricing and policies come from Postgres (lib/server); static content from JSON/Markdown.
// Client components never import this file: they read the catalogue from CatalogProvider and use lib/data/client.
import "server-only";
import { unstable_cache } from "next/cache";
import type { Category, Faq, NewsArticle, Printer, Product, ProductFilter, Review, SiteConfig } from "@/types";
import { filterProducts, buildFacets } from "@/lib/filters";
import { getSettings } from "@/lib/server/settings";
import { getAppearance } from "@/lib/server/appearance";
import { cfg } from "@/lib/server/config";
import { categories, findByPath, leafIdsOf } from "./categories";
import { faqs, materials, news, printers, reviews, site, swatches } from "./content";
import { loadProducts } from "./products";

export async function getCategories(): Promise<Category[]> {
  return categories;
}

export async function getCategoryBySlugPath(path: string[]): Promise<Category | null> {
  return findByPath(path);
}

export async function getAllProducts(): Promise<Product[]> {
  return loadProducts();
}

export async function getProducts(filter: ProductFilter = {}) {
  const all = await loadProducts();
  const scope = filter.category ? all.filter((p) => leafIdsOf(filter.category!).includes(p.categoryId)) : all;
  const items = filterProducts(scope, filter);
  return { items, total: items.length, facets: buildFacets(scope, filter) };
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  return (await loadProducts()).find((p) => p.slug === slug) ?? null;
}

export async function getRelatedProducts(id: string, limit = 6): Promise<Product[]> {
  const products = await loadProducts();
  const p = products.find((x) => x.id === id);
  if (!p) return [];
  const related = p.relatedIds.map((rid) => products.find((x) => x.id === rid)).filter((x): x is Product => !!x);
  const sameCat = products.filter((x) => x.categoryId === p.categoryId && x.id !== id && !p.relatedIds.includes(x.id));
  const sameMat = products.filter((x) => x.material === p.material && x.id !== id && !related.includes(x) && !sameCat.includes(x));
  return [...related, ...sameCat, ...sameMat].slice(0, limit);
}

export async function getPrinters(): Promise<Printer[]> {
  return printers;
}

export async function getFaqs(scope: Faq["scope"] = "home"): Promise<Faq[]> {
  return faqs.filter((f) => f.scope === scope);
}

export async function getReviews(): Promise<Review[]> {
  return reviews;
}

export async function getNews(): Promise<NewsArticle[]> {
  return news;
}

export async function getNewsArticle(slug: string): Promise<NewsArticle | null> {
  return news.find((n) => n.slug === slug) ?? null;
}

/** Static contact facts from site.json; shipping/returns promises from the policy settings (single source, plan F-30). */
export const getSiteConfig = unstable_cache(
  async (): Promise<SiteConfig> => {
    const s = await getSettings();
    const free = s.shipping.freeGroundMinCents === 0 && s.shipping.groundCents === 0;
    const ap = await getAppearance();
    const store = await cfg("store", { phone: "" } as { phone: string });
    const social = ap.social.split("\n").map((l) => l.trim()).map((l) => l.split("|")).filter((p) => p[0]?.trim() && /^https?:\/\//.test(p[1]?.trim() ?? "")).map((p) => ({ label: p[0].trim(), href: p[1].trim() }));
    return {
      ...site,
      ...(ap.announceOn && ap.announce.trim() ? { announcements: [{ text: ap.announce.trim(), href: ap.announceLink.trim() || undefined }] } : {}),
      ...(social.length ? { social } : {}),
      ...(store.phone ? { phone: store.phone, phoneHref: `tel:${store.phone.replace(/[^+\d]/g, "")}` } : {}),
      freeShipping: free,
      shippingLabel: free ? "Free US shipping" : `Free US shipping over $${(s.shipping.freeGroundMinCents / 100).toFixed(0)}`,
      returnsDays: s.policy.returnsDays,
      returnsLabel: `${s.policy.returnsDays}-day returns`,
      expeditedShipping: s.shipping.expeditedCents / 100,
      promoCodes: {}, // promo codes are validated by the server, never shipped to the browser
    };
  },
  ["site-config"],
  { revalidate: 60, tags: ["settings"] },
);

export async function getMaterials() {
  return { materials, swatches };
}
