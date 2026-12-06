import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { EXTRA_DEFAULTS } from "@/lib/admin/settings-schema";
import { cfg } from "./config";
import { getDb, type Queryable } from "./db";
import { sendTemplate } from "./emails";
import { siteUrl } from "./email";
import type { OrderRow } from "./orders";

export interface ReviewSettings { reviewsEnabled: boolean; ratingsEnabled: boolean; reviewsVerifiedOnly: boolean }
export async function reviewSettings(): Promise<ReviewSettings> {
  const p = await cfg("products", EXTRA_DEFAULTS.products as unknown as ReviewSettings);
  return { reviewsEnabled: p.reviewsEnabled !== false, ratingsEnabled: p.ratingsEnabled !== false, reviewsVerifiedOnly: !!p.reviewsVerifiedOnly };
}

export interface PublicReview { id: number; author: string; rating: number; body: string; reply: string; verified: boolean; createdAt: string }

/** Approved reviews of one product, newest first. Cached with the catalogue and refreshed when a review is moderated. */
export const approvedReviews = unstable_cache(
  async (productId: string): Promise<{ reviews: PublicReview[]; open: boolean }> => {
    const db = await getDb();
    const [{ rows }, prod] = await Promise.all([
      db.query<{ id: string; author: string; rating: number; body: string; reply: string; verified: boolean; created_at: Date }>(
        "select id, author, rating, body, reply, verified, created_at from reviews where product_id = $1 and status = 'approved' order by created_at desc, id desc limit 200",
        [productId],
      ),
      db.query<{ on: string | null }>("select admin->>'reviewsEnabled' as on from products where id = $1", [productId]),
    ]);
    return {
      reviews: rows.map((r) => ({ id: Number(r.id), author: r.author, rating: r.rating, body: r.body, reply: r.reply, verified: r.verified, createdAt: new Date(r.created_at).toISOString() })),
      open: prod.rows[0]?.on !== "false",
    };
  },
  ["product-reviews"],
  { revalidate: 300, tags: ["catalog", "reviews"] },
);

/** Recompute the star rating and review count shown on product cards and pages from the approved reviews. */
export async function syncRatings(productIds: string[], q?: Queryable) {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (!ids.length) return;
  const db = q ?? (await getDb());
  await db.query(
    `update products p set data = p.data || jsonb_build_object('rating', coalesce(x.avg, 0), 'reviewCount', x.n), updated_at = now()
       from (select pp.id, round(avg(r.rating)::numeric, 1) as avg, count(r.id)::int as n
             from products pp left join reviews r on r.product_id = pp.id and r.status = 'approved'
             where pp.id = any($1::text[]) group by pp.id) x
      where x.id = p.id`,
    [ids],
  );
  revalidateTag("catalog");
}

export const reviewUrl = (o: Pick<OrderRow, "number" | "lookupToken">) => `${siteUrl()}/review?order=${encodeURIComponent(o.number)}&token=${encodeURIComponent(o.lookupToken)}`;

/** Email the customer a link to review what they bought, once per order (the first time it is marked Completed). */
export async function requestReviews(o: OrderRow) {
  if (!(await reviewSettings()).reviewsEnabled) return;
  const db = await getDb();
  const { rowCount } = await db.query("update orders set review_requested_at = now() where id = $1 and review_requested_at is null", [o.id]);
  if (!rowCount) return;
  const names = [...new Map(o.lines.map((l) => [l.productId, l.name])).values()];
  await sendTemplate("review_request", o.email, {
    order_number: o.number, customer_name: `${o.customer.firstName} ${o.customer.lastName}`.trim() || "there",
    items: names.map((n) => `• ${n}`).join("\n"), review_url: reviewUrl(o),
  });
}
