import Link from "next/link";
import { Badge, Card, DataTable, Field, Notice, PageHead, QuickEdit, RowActions, StatusBadge, btn, input, textarea } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, screenPrefs, type SP } from "@/lib/server/kit";
import { addReview, bulkReviews, replyReview } from "./actions";

interface Row { photos: string[] | null; id: number; product_id: string; pname: string | null; onum: string | null; author: string; email: string; rating: number; body: string; verified: boolean; status: string; reply: string; created_at: Date }

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("reviews");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["date", "rating"], sort: "date", user, screen: "reviews" });
  const db = await getDb();
  const counts = Object.fromEntries((await db.query<{ status: string; n: number }>("select status, count(*)::int as n from reviews group by status")).rows.map((r) => [r.status, r.n]));
  const where = [lp.status === "all" ? "r.status <> 'trash' and r.status <> 'spam'" : "r.status = $1"]; const params: unknown[] = lp.status === "all" ? [] : [lp.status];
  if (lp.q) { params.push(likeOf(lp.q)); where.push(`(r.author ilike $${params.length} or r.body ilike $${params.length} or r.email ilike $${params.length})`); }
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from reviews r where ${where.join(" and ")}`, params)).rows[0].n;
  const rows = (await db.query<Row>(`select r.*, p.data->>'name' as pname, o.number as onum, (select array_agg(ph.id::text order by ph.position, ph.id) from review_photos ph where ph.review_id = r.id) as photos from reviews r left join products p on p.id = r.product_id left join orders o on o.id::text = r.order_id where ${where.join(" and ")} order by ${lp.sort === "rating" ? "r.rating" : "r.id"} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, params)).rows;
  const products = (await db.query<{ id: string; name: string }>("select id, data->>'name' as name from products where status <> 'trash' order by 2")).rows;
  const back = "/admin/products/reviews";
  const all = ["pending", "approved", "spam", "trash"].reduce((n, s) => n + (s === "spam" || s === "trash" ? 0 : (counts[s] ?? 0)), 0);
  return (
    <div>
      <PageHead title="Reviews" />
      <Notice sp={sp} />
      <DataTable<Row> base={back} lp={lp} rows={rows} total={total} rowId={(r) => r.id} screen="reviews" hidden={screenPrefs(user, "reviews").hidden} searchPlaceholder="Search reviews"
        tabs={[{ key: "all", label: "All", count: all }, ...["pending", "approved", "spam", "trash"].map((s) => ({ key: s, label: s[0].toUpperCase() + s.slice(1), count: counts[s] ?? 0 }))]}
        bulk={{ action: bulkReviews, ops: [{ value: "approved", label: "Approve" }, { value: "pending", label: "Unapprove" }, { value: "spam", label: "Mark as spam" }, { value: "trash", label: "Move to Trash" }, ...(lp.status === "trash" ? [{ value: "delete", label: "Delete permanently" }] : [])] }}
        cols={[
          { key: "author", label: "Author", fixed: true, render: (r) => <div><strong>{r.author}</strong>{r.verified && <Badge tone="green">verified buyer</Badge>}<div className="text-xs text-ink-600">{r.email}</div>{r.onum && <Link href={`/admin/orders/${r.onum}`} className="text-xs text-navy-700 hover:underline">Order {r.onum}</Link>}</div> },
          { key: "rating", label: "Rating", sort: "rating", render: (r) => <span className="text-amber-500">{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span> },
          { key: "review", label: "Review", fixed: true, render: (r) => (
            <div className="max-w-md"><p>{r.body || <em className="text-ink-600">No text</em>}</p>
              {r.photos?.length ? <div className="mt-1.5 flex flex-wrap gap-1.5">{r.photos.map((ph) => <a key={ph} href={`/review-photo/${ph}`} target="_blank" rel="noreferrer" title="Open full size">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/review-photo/${ph}/thumb`} alt="Customer photo" className="size-14 rounded border border-line object-cover" /></a>)}</div> : null}
              {r.reply && <p className="mt-1 rounded bg-navy-50 p-2 text-xs"><strong>Reply:</strong> {r.reply}</p>}
              <RowActions>
                <QuickEdit><form action={replyReview} className="space-y-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><textarea name="reply" rows={2} defaultValue={r.reply} className={textarea} /><button className={btn}>Save reply</button></form></QuickEdit>
                {r.status !== "approved" && <form action={bulkReviews}><input type="hidden" name="back" value={back} /><input type="hidden" name="op" value="approved" /><input type="hidden" name="ids" value={r.id} /><button>Approve</button></form>}
                {r.status !== "spam" && <form action={bulkReviews}><input type="hidden" name="back" value={back} /><input type="hidden" name="op" value="spam" /><input type="hidden" name="ids" value={r.id} /><button>Spam</button></form>}
                {r.status !== "trash" && <form action={bulkReviews}><input type="hidden" name="back" value={back} /><input type="hidden" name="op" value="trash" /><input type="hidden" name="ids" value={r.id} /><button className="text-danger">Trash</button></form>}
              </RowActions></div>) },
          { key: "product", label: "Product", render: (r) => r.pname ? <Link href={`/admin/products/${r.product_id}`} className="text-navy-700 hover:underline">{r.pname}</Link> : r.product_id },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          { key: "date", label: "Submitted", render: (r) => when(r.created_at) },
        ]} />
      <Card title="Add a review" className="mt-6">
        <form action={addReview} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Product"><select name="product_id" className={input} required><option value="">Choose…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Reviewer name"><input name="author" required className={input} /></Field>
          <Field label="Email"><input name="email" type="email" className={input} /></Field>
          <Field label="Rating"><select name="rating" defaultValue="5" className={input}>{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></Field>
          <Field label="Review" className="sm:col-span-2"><textarea name="body" rows={2} className={textarea} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="verified" /> Verified owner</label>
          <button className={btn + " w-fit"}>Add review</button>
        </form>
      </Card>
    </div>
  );
}
