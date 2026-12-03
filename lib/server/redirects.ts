import "server-only";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getDb } from "./db";

/**
 * Redirect an old URL (WooCommerce paths, earlier slugs) using the redirects table (plan F-34), else log the 404 and 404.
 * Exact match first, then regex rules, then the longest registered prefix (e.g. /product-category covers /product-category/anything).
 */
export async function redirectOrNotFound(rawPath: string): Promise<never> {
  const path = rawPath.toLowerCase().replace(/\/+$/, "") || "/";
  const db = await getDb();
  let hit: { from_path: string; to_path: string; code: number } | undefined = (await db.query<{ from_path: string; to_path: string; code: number }>(
    `select from_path, to_path, code from redirects
      where not is_regex and (from_path = $1 or $1 like from_path || '/%')
      order by length(from_path) desc limit 1`,
    [path],
  )).rows[0];
  if (!hit) {
    const rx = (await db.query<{ from_path: string; to_path: string; code: number }>("select from_path, to_path, code from redirects where is_regex")).rows;
    for (const r of rx) {
      try {
        const m = new RegExp(r.from_path, "i").exec(path);
        if (m) { hit = { ...r, to_path: r.to_path.replace(/\$(\d)/g, (_, i) => m[Number(i)] ?? "") }; break; }
      } catch { /* invalid pattern: skipped */ }
    }
  }
  if (!hit || hit.to_path === path) {
    let ref: string | null = null;
    try { ref = (await headers()).get("referer"); } catch { /* no request scope */ }
    if (!/\.(png|jpe?g|gif|svg|ico|css|js|map|woff2?|txt|xml)$/i.test(path)) {
      await db.query(`insert into not_found_log(path, referrer) values($1,$2) on conflict (path) do update set hits = not_found_log.hits + 1, last_at = now(), referrer = coalesce($2, not_found_log.referrer)`, [path.slice(0, 400), ref?.slice(0, 400) ?? null]).catch(() => {});
    }
    notFound();
  }
  await db.query("update redirects set hits = hits + 1 where from_path = $1", [hit.from_path]);
  if (hit.code === 302) redirect(hit.to_path);
  permanentRedirect(hit.to_path);
}
