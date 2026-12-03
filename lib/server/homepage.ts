import "server-only";
import { unstable_cache } from "next/cache";
import type { Block } from "@/lib/blocks";
import { cfg } from "./config";
import { getDb } from "./db";
import { READING_DEFAULTS } from "./config";
import type { PostRow } from "./posts";

export const SECTION_LABELS: Record<string, string> = {
  hero: "Hero & printer finder", trust: "Trust bar", categories: "Category grid", bestsellers: "Best sellers", pricing: "Pricing explainer", why: "Why choose us", printers: "Printer strip",
  custom: "Custom labels band", bulk: "Bulk & samples", reviews: "Reviews", materials: "Materials teaser", faq: "FAQ", news: "News teaser", cms: "Custom content (blocks)",
};
export interface SectionCfg { id: string; enabled: boolean; from?: string; to?: string }
export interface HomepageCfg { sections: SectionCfg[]; blocks: Block[] }
export const HOMEPAGE_DEFAULTS: HomepageCfg = { sections: Object.keys(SECTION_LABELS).map((id) => ({ id, enabled: id !== "cms" })), blocks: [] };

/** Saved order/visibility merged with any section ids added since (new sections are appended, enabled). */
export const homepageCfg = unstable_cache(async (): Promise<HomepageCfg> => {
  const c = await cfg("homepage", HOMEPAGE_DEFAULTS);
  const known = new Set(c.sections.map((s) => s.id));
  return { ...c, sections: [...c.sections.filter((s) => SECTION_LABELS[s.id]), ...HOMEPAGE_DEFAULTS.sections.filter((s) => !known.has(s.id))] };
}, ["homepage-cfg"], { revalidate: 60, tags: ["settings"] });

export const sectionActive = (s: SectionCfg, now = Date.now()) => s.enabled && (!s.from || new Date(s.from).getTime() <= now) && (!s.to || new Date(s.to).getTime() >= now);

/** When Settings → Reading points the homepage at a CMS page, return it. */
export const staticHomepage = unstable_cache(async (): Promise<PostRow | null> => {
  const r = await cfg("reading", READING_DEFAULTS);
  if (r.homepage !== "page" || !r.homepageId) return null;
  return (await (await getDb()).query<PostRow>("select * from posts where id = $1 and type = 'page' and status = 'published'", [r.homepageId])).rows[0] ?? null;
}, ["homepage-static"], { revalidate: 60, tags: ["settings"] });
