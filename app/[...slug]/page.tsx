import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlockRenderer } from "@/components/blocks/BlockRenderer";
import { Breadcrumbs } from "@/components/ui/misc";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { type PostRow, runPostSchedule } from "@/lib/server/posts";
import { redirectOrNotFound } from "@/lib/server/redirects";
import { pageMetadata } from "@/lib/seo";

// Only reached for paths no real route matches: published CMS pages first, then the redirects table (plan F-34), else a logged 404.
export const dynamic = "force-dynamic";

async function findPage(segs: string[], preview: boolean): Promise<PostRow | null> {
  await runPostSchedule();
  const db = await getDb();
  const slug = segs[segs.length - 1];
  const rows = (await db.query<PostRow>("select * from posts where type = 'page' and slug = $1", [slug])).rows;
  for (const p of rows) {
    if (p.status !== "published" && !(preview && (await getCurrentUser()))) continue;
    // Verify the parent chain matches the URL (/parent/child).
    let ok = true, cur: PostRow | undefined = p;
    for (let i = segs.length - 2; i >= 0; i--) {
      cur = cur.parent_id ? (await db.query<PostRow>("select * from posts where id = $1", [cur.parent_id])).rows[0] : undefined;
      if (!cur || cur.slug !== segs[i]) { ok = false; break; }
    }
    if (ok && !(cur?.parent_id && segs.length === 1)) return p;
  }
  return null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const segs = (await params).slug.map((s) => decodeURIComponent(s).toLowerCase());
  const p = await findPage(segs, true);
  if (!p) return {};
  const m = pageMetadata({ title: p.seo.title || p.title, description: p.seo.description || p.excerpt || p.title, path: `/${segs.join("/")}` });
  return p.seo.noindex || p.status !== "published" ? { ...m, robots: { index: false, follow: false } } : m;
}

export default async function CatchAll({ params, searchParams }: { params: Promise<{ slug: string[] }>; searchParams: Promise<{ preview?: string }> }) {
  const segs = (await params).slug.map((s) => decodeURIComponent(s).toLowerCase());
  const page = await findPage(segs, !!(await searchParams).preview);
  if (!page) return redirectOrNotFound("/" + segs.join("/"));
  void notFound;
  return (
    <div className={`container-x py-8 lg:py-12 ${page.template === "full" ? "" : "max-w-3xl"}`}>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: page.title }]} />
      <h1 className="text-h1 mt-4">{page.title}</h1>
      {page.status !== "published" && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">Preview: this {page.status} page is not public.</p>}
      <div className="mt-6"><BlockRenderer blocks={page.content} /></div>
    </div>
  );
}
