import "server-only";
import { unstable_cache } from "next/cache";
import { getDb } from "@/lib/server/db";
import type { Product } from "@/types";

/** Published catalogue from Postgres. Cached for 60s and invalidated immediately by admin edits (tag "catalog"). */
export const loadProducts = unstable_cache(
  async (): Promise<Product[]> => {
    const db = await getDb();
    const { rows } = await db.query<{ data: Product }>("select data from products where status = 'published' order by (data->>'sortRank')::numeric, id");
    return rows.map((r) => r.data);
  },
  ["catalog-products"],
  { revalidate: 60, tags: ["catalog"] },
);
