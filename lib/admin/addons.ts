/**
 * Optional admin modules. `false` hides the module from the admin interface (menu, links, widgets, screens);
 * the database, server actions and storefront keep working. Set to `true` to enable it.
 */
export const ADDONS = {
  blog: false, // Posts, post categories and tags, Reading and Discussion settings
  pages: false,
  comments: false,
  marketing: false, // Coupons, marketing overview, newsletter
  seo: false,
  tools: false, // Import/export, site health, privacy, logs, scheduled actions, maintenance, API keys, webhooks
};
export type Addon = keyof typeof ADDONS;
export const hasAddon = (a?: Addon) => !a || ADDONS[a];
