import Link from "next/link";
import { Card, Field, Notice, PageHead, btn, input, textarea } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { SEO_DEFAULTS, getSeo } from "@/lib/server/seo";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { saveSeo } from "./actions";

export default async function Seo({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("seo");
  const sp = await searchParams;
  const s = await getSeo();
  const db = await getDb();
  const missing = (await db.query<{ n: number }>("select count(*)::int n from products where status = 'published' and coalesce(admin->'seo'->>'description','') = ''")).rows[0].n;
  const noindex = (await db.query<{ n: number }>("select (select count(*) from products where admin->'seo'->>'noindex' = 'true')::int + (select count(*) from posts where seo->>'noindex' = 'true')::int as n")).rows[0].n;
  return (
    <div><PageHead title="SEO" /><Notice sp={sp} />
      <p className="mb-4 text-sm text-ink-600">Per-item titles, descriptions and noindex are set in each product, post and page editor. {missing} published product(s) have no custom meta description; {noindex} item(s) are set to noindex. Check <Link className="text-navy-700 hover:underline" href="/sitemap.xml">sitemap.xml</Link> and <Link className="text-navy-700 hover:underline" href="/robots.txt">robots.txt</Link>; fix broken links under <Link className="text-navy-700 hover:underline" href="/admin/redirects/404">404 log</Link>.</p>
      <form action={saveSeo} className="grid max-w-3xl gap-5">
        <Card title="Titles & descriptions"><div className="grid gap-3"><Field label="Title template" hint="%s is replaced by the page title"><input name="titleTemplate" defaultValue={s.titleTemplate} className={input} /></Field><Field label="Default meta description"><textarea name="defaultDescription" rows={2} defaultValue={s.defaultDescription} className={textarea} /></Field><Field label="Default social image URL"><input name="ogImage" defaultValue={s.ogImage} className={input} /></Field></div></Card>
        <Card title="Organization (structured data)"><div className="grid gap-3 sm:grid-cols-2"><Field label="Organization name"><input name="orgName" defaultValue={s.orgName} className={input} /></Field><Field label="Logo URL"><input name="orgLogo" defaultValue={s.orgLogo} className={input} /></Field><Field label="Social profile URLs (one per line)" className="sm:col-span-2"><textarea name="sameAs" rows={3} defaultValue={s.sameAs} className={textarea} /></Field></div>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="jsonLdOrg" defaultChecked={s.jsonLdOrg} /> Output Organization &amp; WebSite JSON-LD</label><label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name="jsonLdProduct" defaultChecked={s.jsonLdProduct} /> Output Product JSON-LD on product pages</label></Card>
        <Card title="Sitemap"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sitemapProducts" defaultChecked={s.sitemapProducts} /> Include products</label><label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name="sitemapPosts" defaultChecked={s.sitemapPosts} /> Include blog posts</label><label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name="sitemapPages" defaultChecked={s.sitemapPages} /> Include pages</label></Card>
        <Card title="robots.txt"><p className="mb-2 text-sm text-ink-600">Lines added after the generated rules. Indexing is controlled by SITE_ENV and Settings → Reading (discourage search engines).</p><textarea name="robotsExtra" rows={5} defaultValue={s.robotsExtra} className={`${textarea} font-mono`} placeholder={"Disallow: /private/\nUser-agent: GPTBot\nDisallow: /"} /></Card>
        <div><button className={btn}>Save SEO settings</button></div>
      </form>
    </div>
  );
}
