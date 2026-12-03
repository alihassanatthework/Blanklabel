import "server-only";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getDb } from "./db";

/**
 * Redirect an old URL (WooCommerce paths, earlier slugs) using the redirects table (plan F-34), else 404.
 * Exact match first, then the longest registered prefix (e.g. /product-category covers /product-category/anything).
 */
export async function redirectOrNotFound(rawPath: string): Promise<never> {
  const path = rawPath.toLowerCase().replace(/\/+$/, "") || "/";
  const db = await getDb();
  const { rows } = await db.query<{ from_path: string; to_path: string; code: number }>(
    `select from_path, to_path, code from redirects
      where from_path = $1 or $1 like from_path || '/%'
      order by length(from_path) desc limit 1`,
    [path],
  );
  const hit = rows[0];
  if (!hit || hit.to_path === path) notFound();
  await db.query("update redirects set hits = hits + 1 where from_path = $1", [hit.from_path]);
  if (hit.code === 302) redirect(hit.to_path);
  permanentRedirect(hit.to_path);
}
