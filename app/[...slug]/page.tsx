import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getDb } from "@/lib/server/db";

// Only reached for paths no real route matches: look the path up in the redirects table (plan F-34), else 404.
export const dynamic = "force-dynamic";

export default async function LegacyRedirect({ params }: { params: Promise<{ slug: string[] }> }) {
  const path = "/" + (await params).slug.map((s) => decodeURIComponent(s).toLowerCase()).join("/");
  const db = await getDb();
  // Exact match first, then the longest registered prefix (e.g. /product-category covers /product-category/anything).
  const { rows } = await db.query<{ from_path: string; to_path: string; code: number }>(
    `select from_path, to_path, code from redirects
      where from_path = $1 or $1 like from_path || '/%'
      order by length(from_path) desc limit 1`,
    [path.replace(/\/+$/, "") || "/"],
  );
  const hit = rows[0];
  if (!hit || hit.to_path === path) notFound();
  await db.query("update redirects set hits = hits + 1 where from_path = $1", [hit.from_path]);
  if (hit.code === 302) redirect(hit.to_path);
  permanentRedirect(hit.to_path);
}
