import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlockRenderer } from "@/components/blocks/BlockRenderer";
import { CommentForm } from "@/components/blocks/CommentForm";
import { Breadcrumbs } from "@/components/ui/misc";
import { DISCUSSION_DEFAULTS, cfg } from "@/lib/server/config";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { type PostRow, runPostSchedule } from "@/lib/server/posts";
import { articleJsonLd, breadcrumbJsonLd, JsonLd, pageMetadata } from "@/lib/seo";
import type { Block } from "@/lib/blocks";

export const dynamic = "force-dynamic";
async function load(slug: string, preview: boolean) {
  await runPostSchedule();
  const db = await getDb();
  const post = (await db.query<PostRow & { author_name: string | null }>("select p.*, u.name as author_name from posts p left join users u on u.id = p.author_id where p.type = 'post' and p.slug = $1", [slug])).rows[0];
  if (!post) return null;
  if (post.status !== "published" && !(preview && (await getCurrentUser()))) return null;
  return post;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await load((await params).slug, true);
  if (!p) return {};
  const m = pageMetadata({ title: p.seo.title || p.title, description: p.seo.description || p.excerpt || p.title, path: `/blog/${p.slug}`, canonical: p.seo.canonical, image: p.seo.og || (p.featured_id ? `/media/${p.featured_id}/large` : undefined), type: "article" });
  return p.seo.noindex || p.status !== "published" ? { ...m, robots: { index: false, follow: false } } : m;
}
export default async function PostPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { slug } = await params;
  const post = await load(slug, !!(await searchParams).preview);
  if (!post) notFound();
  const db = await getDb();
  const s = await cfg("discussion", DISCUSSION_DEFAULTS);
  const comments = (await db.query<{ id: number; parent_id: number | null; author: string; content: string; created_at: Date }>("select id, parent_id, author, content, created_at from comments where post_id = $1 and status = 'approved' order by created_at limit $2", [post.id, s.perPage * 10])).rows;
  const widgets = await cfg("widgets", { blog_sidebar: [], footer_extra: [] } as Record<string, Block[]>);
  const open = s.allowComments && post.comments_open && !(s.closeAfterDays > 0 && post.published_at && Date.now() - new Date(post.published_at).getTime() > s.closeAfterDays * 86400000);
  const render = (parent: number | null, depth: number): React.ReactNode => comments.filter((c) => c.parent_id === parent).map((c) => (
    <li key={c.id} className="mt-4"><p className="text-sm font-semibold">{c.author} <span className="font-normal text-ink-600">· {new Date(c.created_at).toLocaleDateString("en-US")}</span></p><p className="whitespace-pre-line">{c.content}</p>
      {depth < s.threadDepth && <ul className="ml-5 border-l border-line pl-4">{render(c.id, depth + 1)}</ul>}</li>));
  return (
    <article className="container-x max-w-3xl py-8 lg:py-12">
      <JsonLd data={articleJsonLd({ title: post.title, description: post.seo.description || post.excerpt || post.title, path: `/blog/${post.slug}`, published: post.published_at ?? post.created_at, modified: post.updated_at, author: post.author_name, image: post.featured_id ? `/media/${post.featured_id}/large` : undefined })} />
      <JsonLd data={breadcrumbJsonLd([{ label: "Home", href: "/" }, { label: "Blog", href: "/blog" }, { label: post.title }])} />
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Blog", href: "/blog" }, { label: post.title }]} />
      <h1 className="text-h1 mt-4">{post.title}</h1>
      <p className="mt-2 text-sm text-ink-600">{post.author_name ? `By ${post.author_name} · ` : ""}{new Date(post.published_at ?? post.created_at).toLocaleDateString("en-US", { dateStyle: "long" })}</p>
      {post.status !== "published" && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">Preview: this {post.status} post is not public.</p>}
      <div className="mt-6"><BlockRenderer blocks={post.content} /></div>
      <section className="mt-12 border-t border-line pt-6" aria-labelledby="comments-h">
        <h2 id="comments-h" className="text-h3">{comments.length} comment{comments.length === 1 ? "" : "s"}</h2>
        <ul>{render(null, 1)}</ul>
        <div className="mt-6">{open ? <CommentForm postId={post.id} requireEmail={s.requireNameEmail} /> : <p className="text-sm text-ink-600">Comments are closed.</p>}</div>
      </section>
      {(widgets.blog_sidebar?.length ?? 0) > 0 && <aside className="mt-10 rounded-[14px] border border-line bg-white p-5"><BlockRenderer blocks={widgets.blog_sidebar} /></aside>}
      {(widgets.footer_extra?.length ?? 0) > 0 && <div className="mt-6"><BlockRenderer blocks={widgets.footer_extra} /></div>}
    </article>
  );
}
