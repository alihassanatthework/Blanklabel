import type { MetadataRoute } from "next";
import { NOINDEX, SITE_URL } from "@/lib/config";
import { READING_DEFAULTS, cfg } from "@/lib/server/config";
import { getSeo } from "@/lib/server/seo";

export const dynamic = "force-dynamic";
export default async function robots(): Promise<MetadataRoute.Robots> {
  const [reading, seo] = await Promise.all([cfg("reading", READING_DEFAULTS), getSeo()]);
  const closed = NOINDEX || reading.discourage;
  const extra = seo.robotsExtra.split("\n").map((l) => l.trim()).filter((l) => /^Disallow:/i.test(l)).map((l) => l.replace(/^Disallow:\s*/i, "")).filter(Boolean);
  return {
    rules: closed ? { userAgent: "*", disallow: "/" } : { userAgent: "*", allow: "/", disallow: ["/checkout", "/account", "/cart", "/admin", "/api", "/login", "/register", ...extra] },
    sitemap: closed ? undefined : `${SITE_URL}/sitemap.xml`,
  };
}
