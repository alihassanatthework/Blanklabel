import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";
import { getAllProducts, getCategories, getNews } from "@/lib/data";
import { categoryHref, leafIdsOf } from "@/lib/data/categories";
import { absUrl } from "@/lib/seo";
import { mediaSize } from "@/lib/utils";
import { getDb } from "@/lib/server/db";
import { getSeo } from "@/lib/server/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, news] = await Promise.all([getAllProducts(), getCategories(), getNews()]);
  const seo = await getSeo();
  const db = await getDb();
  const cms = (await db.query<{ type: string; slug: string; at: Date; noindex: string | null }>("select type, slug, coalesce(updated_at, created_at) as at, seo->>'noindex' as noindex from posts where status = 'published' and password is null")).rows.filter((r) => r.noindex !== "true");
  const staticPaths = [
    "/",
    "/shop",
    "/printer-finder",
    "/custom-labels",
    "/bulk",
    "/materials-colors",
    "/about",
    "/news",
    "/blog",
    "/contact",
    "/shipping",
    "/returns",
    "/privacy-policy",
    "/terms-and-conditions",
  ];
  return [
    ...staticPaths.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "weekly" as const, priority: p === "/" ? 1 : 0.7 })),
    ...categories.map((c) => {
      const inCat = products.filter((p) => leafIdsOf(c.id).includes(p.categoryId) && p.updatedAt).map((p) => p.updatedAt!).sort();
      return { url: `${SITE_URL}${categoryHref(c)}`, ...(inCat.length ? { lastModified: inCat[inCat.length - 1] } : {}), changeFrequency: "weekly" as const, priority: 0.8 };
    }),
    ...(seo.sitemapPosts ? cms.filter((r) => r.type === "post").map((r) => ({ url: `${SITE_URL}/blog/${r.slug}`, lastModified: r.at, priority: 0.5 })) : []),
    ...(seo.sitemapPages ? cms.filter((r) => r.type === "page").map((r) => ({ url: `${SITE_URL}/${r.slug}`, lastModified: r.at, priority: 0.6 })) : []),
    ...(seo.sitemapProducts ? products.filter((p) => !p.seo?.noindex) : []).map((p) => ({
      url: `${SITE_URL}/product/${p.slug}`,
      ...(p.updatedAt ? { lastModified: p.updatedAt } : {}),
      changeFrequency: "weekly" as const,
      priority: 0.9,
      ...(p.images?.length ? { images: p.images.slice(0, 5).map((i) => absUrl(mediaSize(i, "large"))) } : {}),
    })),
    ...news.map((n) => ({ url: `${SITE_URL}/news/${n.slug}`, lastModified: n.date, priority: 0.5 })),
  ];
}
