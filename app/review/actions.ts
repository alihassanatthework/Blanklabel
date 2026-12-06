"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/server/db";
import { sendTemplate } from "@/lib/server/emails";
import { siteUrl } from "@/lib/server/email";
import { rateLimit } from "@/lib/server/http";
import { getOrderByLookup } from "@/lib/server/orders";
import { preparePhotos, reviewSettings } from "@/lib/server/reviews";

const schema = z.object({
  order: z.string().regex(/^BL-\d{4,10}$/),
  token: z.string().min(10).max(100),
  product_id: z.string().min(1).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  author: z.string().trim().min(1).max(60),
  body: z.string().trim().max(4000),
  website: z.string().max(0).optional(), // honeypot: people leave it empty
});

/** A verified buyer reviews one product from a delivered order. Saved as Pending; it shows only after an admin approves it. */
export async function submitReview(fd: FormData) {
  const raw = Object.fromEntries([...fd.entries()].filter(([k]) => k !== "photos"));
  const back = (extra: string) => `/review?order=${encodeURIComponent(String(raw.order ?? ""))}&token=${encodeURIComponent(String(raw.token ?? ""))}${extra}`;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) redirect(back(`&error=${encodeURIComponent(String(raw.product_id ?? ""))}`));
  const r = parsed.data;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`review:${ip}`, 20, 3600))) redirect(back("&limited=1"));

  const o = await getOrderByLookup(r.order, r.token);
  if (!o || o.status !== "delivered") redirect(back(""));
  const line = o.lines.find((l) => l.productId === r.product_id);
  if (!line || !(await reviewSettings()).reviewsEnabled) redirect(back(""));

  const db = await getDb();
  const prod = (await db.query<{ name: string; on: string | null }>("select data->>'name' as name, admin->>'reviewsEnabled' as on from products where id = $1", [r.product_id])).rows[0];
  if (!prod || prod.on === "false") redirect(back(""));
  let photos: Awaited<ReturnType<typeof preparePhotos>>;
  try { photos = await preparePhotos(fd.getAll("photos").filter((f): f is File => typeof f === "object")); }
  catch (e) { redirect(back(`&error=${encodeURIComponent(r.product_id)}&msg=${encodeURIComponent(e instanceof Error ? e.message : "Those photos could not be used.")}`)); }
  const rows = await db.tx(async (t) => {
    const ins = await t.query<{ id: string }>(
      `insert into reviews(product_id, order_id, author, email, rating, body, verified, status) values($1,$2,$3,$4,$5,$6,true,'pending')
       on conflict (order_id, product_id) where order_id is not null do nothing returning id`,
      [r.product_id, o.id, r.author, o.email, r.rating, r.body],
    );
    for (const [i, ph] of photos.entries()) {
      if (!ins.rows[0]) break;
      await t.query("insert into review_photos(review_id, position, width, height, data, thumb) values($1,$2,$3,$4,$5,$6)", [ins.rows[0].id, i, ph.width, ph.height, ph.data, ph.thumb]);
    }
    return ins.rows;
  });
  if (rows[0]) {
    await sendTemplate("new_review", null, {
      author: r.author, product: prod.name ?? line.name, rating: String(r.rating), order_number: o.number,
      body: (r.body || "(no written review)") + (photos.length ? `\n\n${photos.length} photo${photos.length > 1 ? "s" : ""} attached.` : ""), admin_url: `${siteUrl()}/admin/products/reviews?status=pending`,
    });
  }
  redirect(back(`&done=${encodeURIComponent(r.product_id)}`));
}
