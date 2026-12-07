import { hasAddon, type Addon } from "./addons";

export interface NavItem {
  addon?: Addon;
  href: string;
  label: string;
  cap: string;
  badge?: "comments" | "orders" | "reviews" | "messages";
}
export interface NavGroup {
  addon?: Addon;
  icon?: string;
  section?: string;
  label: string;
  href?: string;
  cap?: string;
  items?: NavItem[];
}

/** Admin menu in WordPress/WooCommerce order. Items are filtered by the signed-in role's capabilities. */
const ALL_NAV: NavGroup[] = [
  { label: "Dashboard", icon: "dashboard", section: "Store", href: "/admin", cap: "dashboard" },
  { label: "Posts", addon: "blog", section: "Add-ons", items: [
    { href: "/admin/posts", label: "All posts", cap: "posts" },
    { href: "/admin/posts/new", label: "Add new", cap: "posts" },
    { href: "/admin/posts/categories", label: "Categories", cap: "edit_others_posts" },
    { href: "/admin/posts/tags", label: "Tags", cap: "edit_others_posts" },
  ] },
  { label: "Media", icon: "media", section: "Website", href: "/admin/media", cap: "media" },
  { label: "Pages", addon: "pages", section: "Add-ons", items: [
    { href: "/admin/pages", label: "All pages", cap: "pages" },
    { href: "/admin/pages/new", label: "Add new", cap: "pages" },
  ] },
  { label: "Comments", addon: "comments", section: "Add-ons", href: "/admin/comments", cap: "comments" },
  { label: "Orders", icon: "orders", section: "Store", items: [
    { href: "/admin/orders", label: "Orders", cap: "orders", badge: "orders" },
    { href: "/admin/orders/new", label: "Add order", cap: "orders" },
    { href: "/admin/customers", label: "Customers", cap: "customers" },
    { href: "/admin/reports/revenue", label: "Reports", cap: "reports" },
  ] },
  { label: "Products", icon: "products", section: "Store", items: [
    { href: "/admin/products", label: "All products", cap: "products" },
    { href: "/admin/products/new", label: "Add new", cap: "products" },
    { href: "/admin/products/categories", label: "Categories", cap: "products" },
    { href: "/admin/products/tags", label: "Tags", cap: "products" },
    { href: "/admin/products/attributes", label: "Attributes", cap: "products" },
    { href: "/admin/products/reviews", label: "Reviews", cap: "reviews", badge: "reviews" },
    { href: "/admin/inventory", label: "Inventory", cap: "inventory" },
    { href: "/admin/products/import", label: "Import / export", cap: "products" },
  ] },
  { label: "Marketing", addon: "marketing", section: "Add-ons", items: [
    { href: "/admin/coupons", label: "Coupons", cap: "promos" },
    { href: "/admin/marketing", label: "Overview", cap: "promos" },
    { href: "/admin/subscribers", label: "Newsletter", cap: "promos" },
  ] },
  { label: "Appearance", icon: "appearance", section: "Website", items: [
    { href: "/admin/appearance/customize", label: "Customize", cap: "appearance" },
    { href: "/admin/appearance/menus", label: "Menus", cap: "appearance" },
    { href: "/admin/appearance/widgets", label: "Widgets", cap: "appearance" },
    { href: "/admin/appearance/homepage", label: "Homepage builder", cap: "appearance" },
  ] },
  { label: "Users", icon: "users", section: "System", items: [
    { href: "/admin/users", label: "All users", cap: "users" },
    { href: "/admin/users/new", label: "Add new", cap: "users" },
    { href: "/admin/roles", label: "Roles", cap: "roles" },
    { href: "/admin/profile", label: "My profile", cap: "dashboard" },
  ] },
  { label: "Tools", addon: "tools", section: "Add-ons", items: [
    { href: "/admin/tools", label: "Overview", cap: "tools" },
    { href: "/admin/tools/import", label: "Import", cap: "tools" },
    { href: "/admin/tools/export", label: "Export", cap: "tools" },
    { href: "/admin/tools/health", label: "Site health", cap: "tools" },
    { href: "/admin/tools/privacy", label: "Privacy requests", cap: "tools" },
    { href: "/admin/tools/logs", label: "Logs", cap: "tools" },
    { href: "/admin/tools/scheduled", label: "Scheduled actions", cap: "tools" },
    { href: "/admin/tools/maintenance", label: "Maintenance", cap: "tools" },
    { href: "/admin/tools/api-keys", label: "REST API keys", cap: "security" },
    { href: "/admin/tools/webhooks", label: "Webhooks", cap: "security" },
  ] },
  { label: "Settings", icon: "settings", section: "System", items: [
    { href: "/admin/settings", label: "General", cap: "settings" },
    { href: "/admin/settings/reading", label: "Reading", cap: "settings", addon: "blog" },
    { href: "/admin/settings/discussion", label: "Discussion", cap: "settings", addon: "blog" },
    { href: "/admin/settings/media", label: "Media", cap: "settings" },
    { href: "/admin/settings/permalinks", label: "Permalinks", cap: "settings" },
    { href: "/admin/settings/privacy", label: "Privacy", cap: "settings" },
    { href: "/admin/settings/store", label: "Store", cap: "settings" },
    { href: "/admin/settings/store/inventory", label: "Inventory & products", cap: "settings" },
    { href: "/admin/settings/store/tax", label: "Tax", cap: "settings" },
    { href: "/admin/settings/store/shipping", label: "Shipping", cap: "settings" },
    { href: "/admin/settings/store/payments", label: "Payments", cap: "settings" },
    { href: "/admin/settings/store/accounts", label: "Accounts & privacy", cap: "settings" },
    { href: "/admin/settings/store/emails", label: "Emails", cap: "settings" },
    { href: "/admin/settings/store/advanced", label: "Advanced", cap: "settings" },
  ] },
  { label: "SEO", addon: "seo", section: "Add-ons", href: "/admin/seo", cap: "seo" },
  { label: "Redirects", icon: "redirects", section: "Website", items: [
    { href: "/admin/redirects", label: "Redirects", cap: "content" },
    { href: "/admin/redirects/404", label: "404 log", cap: "content" },
  ] },
  { label: "Forms", icon: "forms", section: "Website", items: [
    { href: "/admin/forms", label: "Forms", cap: "forms" },
    { href: "/admin/forms/submissions", label: "Submissions", cap: "forms" },
    { href: "/admin/messages", label: "Contact messages", cap: "messages", badge: "messages" },
  ] },
  { label: "Security", icon: "security", section: "System", items: [
    { href: "/admin/security", label: "Security", cap: "security" },
    { href: "/admin/security/audit", label: "Activity log", cap: "security" },
    { href: "/admin/backups", label: "Backups", cap: "security" },
    { href: "/admin/trash", label: "Trash", cap: "dashboard" },
  ] },
  { label: "Integrations", icon: "integrations", section: "System", href: "/admin/integrations", cap: "settings" },
];

const SECTIONS = ["Store","Website","System","Add-ons"];

/** The menu without unpurchased add-ons, grouped by section. */
export const ADMIN_NAV: NavGroup[] = ALL_NAV.filter((g) => hasAddon(g.addon))
  .map((g) => (g.items ? { ...g, items: g.items.filter((i) => hasAddon(i.addon)) } : g))
  .sort((a, b) => SECTIONS.indexOf(a.section!) - SECTIONS.indexOf(b.section!));
