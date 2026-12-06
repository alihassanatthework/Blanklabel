import "server-only";
import { unstable_cache } from "next/cache";
import { getDb } from "@/lib/server/db";
import type { Product } from "@/types";

/** Published catalogue from Postgres. Cached for 60s and invalidated immediately by admin edits (tag "catalog"). */
export const loadProducts = unstable_cache(
  async (): Promise<Product[]> => {
    const db = await getDb();
    // SEO fields and FAQs are edited in the admin (products.admin) but shown on the storefront, so they ride along with the data.
    const { rows } = await db.query<{ data: Product }>(
      `select data || jsonb_strip_nulls(jsonb_build_object('seo', admin->'seo', 'faqs', admin->'faqs', 'updatedAt', to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))) as data
         from products where status = 'published' order by (data->>'sortRank')::numeric, id`,
    );
    return rows.map((r) => r.data);
  },
  ["catalog-products"],
  { revalidate: 60, tags: ["catalog"] },
);
