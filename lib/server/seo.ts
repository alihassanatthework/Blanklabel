import "server-only";
import { unstable_cache } from "next/cache";
import { cfg } from "./config";

export const SEO_DEFAULTS = { titleTemplate: "%s | BlankLabels.com", defaultDescription: "", ogImage: "", orgName: "BlankLabels.com", orgLogo: "", sameAs: "", sitemapProducts: true, sitemapPosts: true, sitemapPages: true, robotsExtra: "", jsonLdProduct: true, jsonLdOrg: true };
export const getSeo = unstable_cache(() => cfg("seo", SEO_DEFAULTS), ["seo-cfg"], { revalidate: 60, tags: ["settings"] });
