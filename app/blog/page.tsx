import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/ui/misc";
import { READING_DEFAULTS, cfg } from "@/lib/server/config";
import { getDb } from "@/lib/server/db";
import { excerptOf, runPostSchedule, type PostRow } from "@/lib/server/posts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata({ title: "Label Printing Guides & Tips", description: "Guides to blank labels, thermal printing, sheet labels and shipping from the BlankLabels team in Charlotte, NC.", path: "/blog" });

export default async function Blog({ searchParams }: { searchParams: Promise<{ page?: string; tag?: string; cat?: string }> }) {
  await runPostSchedule();
  const sp = await searchParams;
  const s = await cfg("reading", READING_DEFAULTS);
  const page = Math.max(1, Number(sp.page) || 1);
  const db = await getDb();
  const term = sp.tag || sp.cat;
  const params: unknown[] = [];
  let tf = "";
  if (term) { params.push(term); tf = `and exists (select 1 from object_terms o join terms t on t.id = o.term_id where o.object_type = 'post' and o.object_id = p.id::text and t.slug = $1)`; }
  const total = (await db.query<{ n: number }>(`select count(*)::int n from posts p where type='post' and status='published' ${tf}`, params)).rows[0].n;
  const rows = (await db.query<PostRow>(`select * from posts p where type='post' and status='published' ${tf} order by sticky desc, published_at desc limit ${s.postsPerPage} offset ${(page - 1) * s.postsPerPage}`, params)).rows;
  const pages = Math.max(1, Math.ceil(total / s.postsPerPage));
  return (
    <div className="container-x py-8 lg:py-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Blog" }]} />
      <h1 className="text-h1 mt-4">Blog</h1>
      {rows.length === 0 && <p className="mt-6 text-ink-600">No posts yet.</p>}
      <ul className="mt-8 grid gap-6 md:grid-cols-2">
        {rows.map((p) => <li key={p.id} className="rounded-[14px] border border-line bg-white p-5"><h2 className="text-h3"><Link href={`/blog/${p.slug}`} className="hover:underline">{p.title}</Link></h2><p className="mt-1 text-xs text-ink-600">{new Date(p.published_at ?? p.created_at).toLocaleDateString("en-US", { dateStyle: "long" })}</p><p className="mt-2 text-ink-600">{excerptOf(p)}</p></li>)}
      </ul>
      {pages > 1 && <nav className="mt-8 flex gap-2" aria-label="Pages">{Array.from({ length: pages }, (_, i) => i + 1).map((n) => <Link key={n} href={`/blog?page=${n}`} aria-current={n === page ? "page" : undefined} className={`inline-flex h-10 min-w-10 items-center justify-center rounded-[8px] border px-2 font-semibold ${n === page ? "border-navy-700 bg-navy-700 text-white" : "border-line"}`}>{n}</Link>)}</nav>}
    </div>
  );
}
