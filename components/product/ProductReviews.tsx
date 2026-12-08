import { BadgeCheck, MessageSquareReply } from "lucide-react";
import { Stars } from "@/components/ui/misc";
import type { PublicReview } from "@/lib/server/reviews";
import { ReviewPhotoGallery } from "./ReviewPhotoGallery";

const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function ReviewItem({ r, ratings }: { r: PublicReview; ratings: boolean }) {
  return (
    <li className="border-line border-b py-5 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {ratings && <Stars rating={r.rating} size={16} />}
        <span className="text-navy-900 font-semibold">{r.author}</span>
        {r.verified && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600">
            <BadgeCheck aria-hidden className="size-3.5" /> Verified buyer
          </span>
        )}
        <span className="text-ink-600 text-sm">{date(r.createdAt)}</span>
      </div>
      {r.body && <p className="text-ink-900 mt-2 text-[15px] leading-relaxed whitespace-pre-line">{r.body}</p>}
      {r.photos.length > 0 && <div className="mt-3"><ReviewPhotoGallery photos={r.photos} label={`Photos from ${r.author}`} /></div>}
      {r.reply && (
        <div className="bg-navy-50 mt-3 rounded-[10px] p-3 text-sm">
          <p className="text-navy-900 flex items-center gap-1.5 font-semibold">
            <MessageSquareReply aria-hidden className="size-4" /> Reply from BlankLabels
          </p>
          <p className="text-ink-600 mt-1 whitespace-pre-line">{r.reply}</p>
        </div>
      )}
    </li>
  );
}

/** Customer reviews section of a product page: only reviews an admin has approved. */
export function ProductReviews({ reviews, ratings }: { reviews: PublicReview[]; ratings: boolean }) {
  const n = reviews.length;
  const avg = n ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / n) * 10) / 10 : 0;
  const first = reviews.slice(0, 5), rest = reviews.slice(5);
  const allPhotos = reviews.flatMap((r) => r.photos);
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-24">
      <h2 id="reviews-title" className="text-h2 mb-6">Customer reviews</h2>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="border-line h-fit rounded-[16px] border bg-white p-5">
          {n ? (
            <>
              {ratings && (
                <div className="flex items-center gap-3">
                  <span className="text-navy-900 text-4xl font-bold tabular-nums">{avg.toFixed(1)}</span>
                  <div>
                    <Stars rating={avg} size={18} />
                    <p className="text-ink-600 mt-0.5 text-sm">{n} review{n > 1 ? "s" : ""}</p>
                  </div>
                </div>
              )}
              {ratings && (
                <ul className="mt-4 space-y-1.5" aria-label="Rating breakdown">
                  {[5, 4, 3, 2, 1].map((s) => {
                    const c = reviews.filter((r) => r.rating === s).length;
                    return (
                      <li key={s} className="flex items-center gap-2 text-sm">
                        <span className="text-ink-600 w-10">{s} star</span>
                        <span className="bg-bg h-2 flex-1 overflow-hidden rounded-full">
                          <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(c / n) * 100}%` }} />
                        </span>
                        <span className="text-ink-600 w-6 text-right tabular-nums">{c}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {!ratings && <p className="text-navy-900 font-semibold">{n} review{n > 1 ? "s" : ""}</p>}
              {allPhotos.length > 0 && (
                <div className="border-line mt-4 border-t pt-4">
                  <p className="text-navy-900 mb-2 text-sm font-semibold">Customer photos ({allPhotos.length})</p>
                  <ReviewPhotoGallery photos={allPhotos.slice(0, 12)} size="sm" label="Customer photos" />
                </div>
              )}
            </>
          ) : (
            <p className="text-navy-900 font-semibold">No reviews yet</p>
          )}
          <p className="text-ink-600 mt-4 text-sm">
            Reviews come from verified buyers. After your order is delivered, we email you a link to rate what you bought and add photos.
          </p>
        </div>
        <div>
          {n ? (
            <>
              <ul>{first.map((r) => <ReviewItem key={r.id} r={r} ratings={ratings} />)}</ul>
              {rest.length > 0 && (
                <details className="group">
                  <summary className="text-navy-700 mt-2 cursor-pointer list-none font-semibold hover:underline group-open:hidden">Show all {n} reviews</summary>
                  <ul>{rest.map((r) => <ReviewItem key={r.id} r={r} ratings={ratings} />)}</ul>
                </details>
              )}
            </>
          ) : (
            <p className="text-ink-600 border-line rounded-[16px] border border-dashed p-6">Be the first to review this product. Buy it, and once your order arrives you&apos;ll get an email inviting you to share your rating.</p>
          )}
        </div>
      </div>
    </section>
  );
}
