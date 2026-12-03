import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "./db";
import type { SessionUser } from "./auth";

export type SP = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export interface ListParams {
  page: number;
  perPage: number;
  q: string;
  sort: string;
  dir: "asc" | "desc";
  status: string;
  offset: number;
}
/** Standard list query string: page, per, q, sort, dir, status (WordPress-style All | Published | Trash tabs). */
export function listParams(sp: SP, opts: { perPage?: number; sort?: string; dir?: "asc" | "desc"; sorts?: string[]; user?: SessionUser | null; screen?: string } = {}): ListParams {
  const prefs = opts.user && opts.screen ? screenPrefs(opts.user, opts.screen) : undefined;
  const perPage = Math.min(200, Math.max(5, Number(one(sp.per)) || prefs?.perPage || opts.perPage || 20));
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const sortRaw = one(sp.sort);
  const sort = opts.sorts ? (opts.sorts.includes(sortRaw) ? sortRaw : (opts.sort ?? opts.sorts[0])) : (opts.sort ?? "id");
  const dir = one(sp.dir) === "asc" ? "asc" : one(sp.dir) === "desc" ? "desc" : (opts.dir ?? "desc");
  return { page, perPage, q: one(sp.q).trim().slice(0, 100), sort, dir, status: one(sp.status) || "all", offset: (page - 1) * perPage };
}

export function screenPrefs(user: SessionUser | null | undefined, screen: string): { perPage?: number; hidden: string[] } {
  const p = (user?.prefs?.[`screen_${screen}`] ?? {}) as { perPage?: number; hidden?: string[] };
  return { perPage: p.perPage, hidden: Array.isArray(p.hidden) ? p.hidden : [] };
}

export const likeOf = (q: string) => `%${q.replace(/[\%_]/g, (c) => "\\" + c)}%`;

/** Redirect back to an admin screen with a flash notice (rendered by <Notice/>). */
export function flash(path: string, message: string, type: "ok" | "error" | "warn" | "info" = "ok"): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}notice=${encodeURIComponent(message)}&nt=${type}`);
}

export const idsFrom = (fd: FormData) => fd.getAll("ids").map(String).filter(Boolean);
export const numIds = (fd: FormData) => idsFrom(fd).map(Number).filter((n) => Number.isInteger(n) && n > 0);
export const str = (fd: FormData, k: string, max = 5000) => String(fd.get(k) ?? "").trim().slice(0, max);
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "1" || fd.get(k) === "true";
export const intOr = (fd: FormData, k: string, d = 0) => {
  const n = Math.trunc(Number(fd.get(k)));
  return Number.isFinite(n) ? n : d;
};
export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "item";

/** Unique slug within a table/column (appends -2, -3 ...). */
export async function uniqueSlug(table: string, base: string, where = "", params: unknown[] = [], exceptId?: string | number) {
  const db = await getDb();
  let slug = slugify(base);
  for (let i = 2; i < 200; i++) {
    const { rows } = await db.query(
      `select 1 from ${table} where slug = $1 ${where} ${exceptId !== undefined ? `and id <> $${params.length + 2}` : ""} limit 1`,
      [slug, ...params, ...(exceptId !== undefined ? [exceptId] : [])],
    );
    if (!rows[0]) return slug;
    slug = `${slugify(base)}-${i}`;
  }
  return `${slugify(base)}-${Date.now()}`;
}

export const zInt = z.coerce.number().int();

/** Set a user pref (screen options, dashboard layout, ...). */
export async function setPref(userId: string, key: string, value: unknown) {
  const db = await getDb();
  await db.query("update users set prefs = jsonb_set(prefs, $2::text[], $3::jsonb, true) where id = $1", [userId, [key], JSON.stringify(value)]);
}

export async function logApp(level: "info" | "warn" | "error", source: string, message: string, context?: unknown) {
  try {
    const db = await getDb();
    await db.query("insert into app_logs(level, source, message, context) values($1,$2,$3,$4::jsonb)", [level, source, message.slice(0, 1000), context === undefined ? null : JSON.stringify(context)]);
  } catch {
    /* logging must never break a request */
  }
}
