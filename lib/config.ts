// Single source for shipping / returns / contact facts (ASSUMPTION A3). Reads site.json.
import { site } from "./data/content";

export { site };

export const fullAddress = `${site.address.line1}, ${site.address.city}, ${site.address.state} ${site.address.zip}`;

export const SITE_URL = "https://www.blanklabels.com";

export const titleFor = (page: string) => `${page} | BlankLabels.com - Made in USA Labels`;

/**
 * Launch switch (plan F-35). Every non-production deployment stays noindex. Set SITE_ENV=production on the live
 * deployment (at build and run time) to allow indexing; DEMO_NOINDEX=true still forces noindex.
 */
export const NOINDEX = process.env.SITE_ENV !== "production" || process.env.DEMO_NOINDEX === "true";
