import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { ReviewPhotos } from "@/components/product/ReviewPhotos";
import { StarPicker } from "@/components/product/StarPicker";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Stars } from "@/components/ui/misc";
import { getAllProducts } from "@/lib/data";
import { mediaSize } from "@/lib/utils";
import { getDb } from "@/lib/server/db";
import { getOrderByLookup } from "@/lib/server/orders";
import { reviewSettings } from "@/lib/server/reviews";
import { submitReview } from "./actions";

export const metadata: Metadata = { title: "Review your order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const field = "border-line focus:border-navy-700 focus:ring-navy-700/20 w-full rounded-[10px] border bg-white px-3 py-2.5 text-[15px] outline-none focus:ring-[3px]";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="container-x py-12 lg:py-16">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-h2">{title}</h1>
        <div className="mt-6 space-y-5">{children}</div>
      </div>
    </div>
  );
}

export default async function ReviewPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const number = one(sp.order), token = one(sp.token);
  const o = /^BL-\d{4,10}$/.test(number) && token.length >= 10 && token.length <= 100 ? await getOrderByLookup(number, token) : null;
  if (!o)
    return (
      <Shell title="Review link not found">
        <Card className="p-6">
          <p className="text-ink-600">This review link isn&apos;t valid. Please use the link from your order email, or <Link href="/contact" className="text-navy-700 underline">contact us</Link>.</p>
        </Card>
      </Shell>
    );
  if (!(await reviewSettings()).reviewsEnabled)
    return (
      <Shell title="Reviews are closed">
        <Card className="p-6"><p className="text-ink-600">We aren&apos;t taking product reviews at the moment. Thank you for your order {o.number}.</p></Card>
      </Shell>
    );
  if (o.status !== "delivered")
    return (
      <Shell title="Not delivered yet">
        <Card className="p-6"><p className="text-ink-600">You can review the products in order <strong>{o.number}</strong> once it has been delivered. We&apos;ll email you a review link when it&apos;s complete.</p></Card>
      </Shell>
    );

  const db = await getDb();
  const ids = [...new Set(o.lines.map((l) => l.productId))];
  const [catalog, existing, open] = await Promise.all([
    getAllProducts(),
    db.query<{ product_id: string; status: string; rating: number; body: string; photos: number }>("select product_id, status, rating, body, (select count(*)::int from review_photos ph where ph.review_id = reviews.id) as photos from reviews where order_id = $1", [o.id]),
    db.query<{ id: string; on: string | null }>("select id, admin->>'reviewsEnabled' as on from products where id = any($1::text[])", [ids]),
  ]);
  const mine = new Map(existing.rows.map((r) => [r.product_id, r]));
  const closed = new Set(open.rows.filter((r) => r.on === "false").map((r) => r.id));
  const items = ids.map((id) => ({ id, line: o.lines.find((l) => l.productId === id)!, p: catalog.find((x) => x.id === id) }));
  const defaultName = [o.customer.firstName, o.customer.lastName ? `${o.customer.lastName[0]}.` : ""].filter(Boolean).join(" ");
  const done = one(sp.done), error = one(sp.error), left = items.filter((i) => !mine.has(i.id) && !closed.has(i.id)).length;

  return (
    <Shell title="Review your order">
      <p className="text-ink-600 -mt-3">
        Order <strong className="text-navy-900">{o.number}</strong> · {left ? `${left} product${left > 1 ? "s" : ""} left to review` : "Thank you, you've reviewed everything in this order."}
      </p>
      {one(sp.limited) && <p role="alert" className="rounded-[10px] bg-amber-50 p-3 text-sm text-amber-800">Too many reviews from this connection. Please try again later.</p>}
      {items.map(({ id, line, p }) => {
        const r = mine.get(id);
        const img = p?.images?.[0];
        return (
          <Card key={id} className="p-5 sm:p-6" id={`p-${id}`}>
            <div className="flex items-center gap-4">
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSize(img, "thumb")} alt="" width={64} height={64} className="border-line size-16 shrink-0 rounded-[10px] border bg-white object-contain" />
              ) : <div className="bg-bg size-16 shrink-0 rounded-[10px]" />}
              <div className="min-w-0">
                <p className="text-navy-900 font-semibold">{p?.name ?? line.name}</p>
                {p && <Link href={`/product/${p.slug}`} className="text-navy-700 text-sm hover:underline">View product</Link>}
              </div>
            </div>
            {r ? (
              <div className="bg-bg mt-4 rounded-[10px] p-4" role={done === id ? "status" : undefined}>
                <p className="text-navy-900 flex items-center gap-2 text-sm font-semibold">
                  {r.status === "approved" ? <><CheckCircle2 aria-hidden className="size-4 text-teal-600" /> Your review is published</> : <><Clock aria-hidden className="size-4 text-amber-600" /> {done === id ? "Thank you! Your review was received and will appear once our team approves it." : "Your review was received and is waiting for approval."}</>}
                </p>
                <div className="mt-2"><Stars rating={r.rating} size={16} /></div>
                {r.body && <p className="text-ink-600 mt-1 text-sm">{r.body}</p>}
                {r.photos > 0 && <p className="text-ink-600 mt-1 text-xs">{r.photos} photo{r.photos > 1 ? "s" : ""} attached</p>}
              </div>
            ) : closed.has(id) ? (
              <p className="text-ink-600 mt-4 text-sm">Reviews are turned off for this product.</p>
            ) : (
              <form action={submitReview} className="mt-5 space-y-4">
                <input type="hidden" name="order" value={o.number} />
                <input type="hidden" name="token" value={token} />
                <input type="hidden" name="product_id" value={id} />
                <div aria-hidden className="absolute -left-[9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
                <StarPicker />
                <label className="block">
                  <span className="text-navy-900 mb-1.5 block text-sm font-semibold">Your review <span className="text-ink-600 font-normal">(optional)</span></span>
                  <textarea name="body" rows={4} maxLength={4000} className={field} placeholder="How did the labels print? Did they fit your printer? Anything other buyers should know?" />
                </label>
                <ReviewPhotos />
                <label className="block max-w-xs">
                  <span className="text-navy-900 mb-1.5 block text-sm font-semibold">Name shown with your review</span>
                  <input name="author" required maxLength={60} defaultValue={defaultName} className={field} />
                </label>
                {error === id && <p role="alert" className="text-danger text-sm">{one(sp.msg) || "Please choose a star rating and enter your name."}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  <button className={buttonClass("primary", "sm")}>Submit review</button>
                  <span className="text-ink-600 text-xs">Reviews are checked by our team before they appear on the site.</span>
                </div>
              </form>
            )}
          </Card>
        );
      })}
    </Shell>
  );
}
