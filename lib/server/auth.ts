import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "./db";
import { newToken, sha256 } from "./password";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  company: string | null;
  role: Role;
  emailVerified: boolean;
  savedPrinters: string[];
  prefs: Record<string, unknown>;
  username: string | null;
  displayName: string;
  totpEnabled: boolean;
}

const COOKIE = "bl_session";
const SESSION_DAYS = 30;
const prod = process.env.NODE_ENV === "production";

export async function startSession(userId: string, meta?: { ua?: string | null; ip?: string | null }) {
  const db = await getDb();
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query("insert into sessions(token_hash, user_id, expires_at, user_agent, ip) values($1,$2,$3,$4,$5)", [sha256(token), userId, expires, meta?.ua?.slice(0, 200) ?? null, meta?.ip ?? null]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: prod, sameSite: "lax", path: "/", expires });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.query("delete from sessions where token_hash = $1", [sha256(token)]);
  }
  jar.delete(COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const { rows } = await db.query<{
    id: string;
    email: string;
    name: string;
    phone: string | null;
    company: string | null;
    role: Role;
    email_verified: boolean;
    saved_printers: string[];
    prefs: Record<string, unknown>;
    username: string | null;
    display_name: string;
    totp_enabled: boolean;
  }>(
    `select u.id, u.email, u.name, u.phone, u.company, u.role, u.email_verified, u.saved_printers, u.prefs, u.username, u.display_name, u.totp_enabled
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now() and u.trashed_at is null`,
    [sha256(token)],
  );
  const u = rows[0];
  return u
    ? { id: u.id, email: u.email, name: u.name, phone: u.phone, company: u.company, role: u.role, emailVerified: u.email_verified, savedPrinters: u.saved_printers, prefs: u.prefs ?? {}, username: u.username, displayName: u.display_name || u.name, totpEnabled: u.totp_enabled }
    : null;
}

/**
 * Capabilities (WordPress style). A "capability" is a string; roles hold lists of them. Built-in roles live in code,
 * custom roles in the roles table. Checked on the server for every admin page and action.
 */
export const CAPABILITIES: Record<string, string> = {
  dashboard: "See the dashboard and admin area",
  products: "Manage products, categories, tags, attributes",
  orders: "View and process orders",
  refunds: "Issue refunds",
  inventory: "Manage stock",
  customers: "View customers",
  promos: "Manage coupons and marketing",
  reviews: "Moderate product reviews",
  messages: "Read contact messages",
  content: "Redirects and legacy URLs",
  media: "Upload and manage media",
  posts: "Write posts",
  pages: "Manage pages",
  publish_posts: "Publish posts without review",
  edit_others_posts: "Edit posts written by others",
  comments: "Moderate comments",
  appearance: "Customize appearance, menus, widgets",
  reports: "View reports and analytics",
  settings: "Change store and site settings",
  users: "Manage users",
  roles: "Edit roles and capabilities",
  tools: "Import, export, site health, logs, scheduled actions",
  seo: "SEO and sitemaps",
  forms: "Forms and submissions",
  security: "Security, backups, API keys, webhooks",
};
const ALL = Object.keys(CAPABILITIES);
const SHOP = ["dashboard", "products", "orders", "refunds", "inventory", "customers", "promos", "reviews", "messages", "media", "reports", "content", "forms"];
export const BUILTIN_ROLES: Record<string, { label: string; caps: string[] }> = {
  admin: { label: "Administrator", caps: ALL },
  manager: { label: "Shop Manager", caps: SHOP },
  editor: { label: "Editor", caps: ["dashboard", "posts", "pages", "publish_posts", "edit_others_posts", "comments", "media", "content", "seo"] },
  author: { label: "Author", caps: ["dashboard", "posts", "publish_posts", "media"] },
  contributor: { label: "Contributor", caps: ["dashboard", "posts"] },
  content: { label: "Content", caps: ["dashboard", "content", "pages", "posts", "media", "seo"] },
  fulfilment: { label: "Fulfilment", caps: ["dashboard", "orders", "inventory"] },
  subscriber: { label: "Subscriber", caps: [] },
  customer: { label: "Customer", caps: [] },
};
export type Role = string;

let roleCache: { at: number; map: Map<string, { label: string; caps: string[] }> } | null = null;
export function clearRoleCache() {
  roleCache = null;
}
/** Every role (built-in + custom from the database), cached for 30 seconds. */
export async function allRoles() {
  if (roleCache && Date.now() - roleCache.at < 30_000) return roleCache.map;
  const map = new Map<string, { label: string; caps: string[] }>(Object.entries(BUILTIN_ROLES));
  try {
    const db = await getDb();
    const { rows } = await db.query<{ slug: string; label: string; caps: string[]; builtin: boolean }>("select slug, label, caps, builtin from roles");
    for (const r of rows) map.set(r.slug, { label: r.label, caps: Array.isArray(r.caps) ? r.caps : [] });
  } catch {
    /* table not ready yet: built-ins only */
  }
  roleCache = { at: Date.now(), map };
  return map;
}
export async function capsOf(role: string | undefined): Promise<string[]> {
  if (!role) return [];
  return (await allRoles()).get(role)?.caps ?? [];
}
export type Area = string;
export async function can(user: { role: string } | null | undefined, cap: string): Promise<boolean> {
  return !!user && (await capsOf(user.role)).includes(cap);
}
/** Sync check for the built-in roles only (kept for existing callers). */
export const canAccess = (role: Role | undefined, area: Area) => !!role && (BUILTIN_ROLES[role]?.caps ?? []).includes(area);

/** Use in admin pages / server actions. Redirects to login when signed out; 404 when the role lacks the capability. */
export async function requireStaff(area: Area): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (!(await can(user, area))) notFound(); // do not reveal that /admin exists to non-staff
  if (area !== "dashboard" && !user.totpEnabled && user.role !== "customer") {
    // Optional policy (Security screen): staff must enable two-factor authentication before using other admin areas.
    const { rows } = await (await getDb()).query<{ value: { enforce2fa?: boolean } }>("select value from settings where key = 'security'");
    if (rows[0]?.value?.enforce2fa) redirect("/admin/profile?notice=" + encodeURIComponent("Two-factor authentication is required for staff. Set it up below to continue.") + "&nt=warn");
  }
  return user;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
