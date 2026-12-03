import Link from "next/link";
import { notFound } from "next/navigation";
import { Autosave } from "@/components/admin/Autosave";
import { BlockEditor } from "@/components/admin/BlockEditor";
import { Card, DataTable, Field, Notice, PageHead, QuickEdit, RowActions, StatusBadge, btn, btnGhost, field, input, textarea } from "@/components/admin/kit";
import { MediaPick } from "@/components/admin/MediaPick";
import { SeoPanel } from "@/components/admin/SeoPanel";
import { when } from "@/components/admin/ui";
import { blocksText } from "@/lib/blocks";
import { capsOf, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, one, screenPrefs, type SP } from "@/lib/server/kit";
import { type PostType, capFor, getPost, runPostSchedule, takeLock } from "@/lib/server/posts";
import { termNames } from "@/lib/server/products";
import { bulkPosts, postRowAction, quickEditPost, restoreRevision, savePostAction } from "@/app/admin/posts/actions";

interface Row { id: number; title: string; slug: string; status: string; author: string | null; author_id: string | null; created_at: Date; updated_at: Date; published_at: Date | null; publish_at: Date | null; comments: number; cats: string | null; comments_open: boolean; parent_title: string | null }
const dtl = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 16) : "");

export async function PostList({ type, sp }: { type: PostType; sp: SP }) {
  const user = await requireStaff(capFor(type));
  await runPostSchedule();
  const caps = await capsOf(user.role);
  const label = type === "page" ? "Pages" : "Posts", base = type === "page" ? "/admin/pages" : "/admin/posts";
  const screen = type === "page" ? "pages" : "posts";
  const lp = listParams(sp, { sorts: ["title", "author", "date", "comments"], sort: "date", user, screen });
  const db = await getDb();
  const mine = caps.includes("edit_others_posts") ? "" : `and p.author_id = '${user.id}'`;
  const counts = Object.fromEntries((await db.query<{ status: string; n: number }>(`select status, count(*)::int n from posts p where type = $1 ${mine} group by 1`, [type])).rows.map((r) => [r.status, r.n]));
  const total = Object.entries(counts).filter(([s]) => s !== "trash").reduce((a, [, n]) => a + n, 0);
  const mineN = (await db.query<{ n: number }>("select count(*)::int n from posts where type = $1 and author_id = $2 and status <> 'trash'", [type, user.id])).rows[0].n;
  const cat = one(sp.cat), author = one(sp.author);
  const where = ["p.type = $1", lp.status === "trash" ? "p.status = 'trash'" : "p.status <> 'trash'"]; const p: unknown[] = [type];
  if (!["all", "trash", "mine"].includes(lp.status)) { p.push(lp.status); where.push(`p.status = $${p.length}`); }
  if (lp.status === "mine") { p.push(user.id); where.push(`p.author_id = $${p.length}`); }
  if (author) { p.push(author); where.push(`p.author_id::text = $${p.length}`); }
  if (cat) { p.push(cat); where.push(`exists (select 1 from object_terms o where o.object_type='post' and o.object_id = p.id::text and o.term_id = $${p.length}::bigint)`); }
  if (lp.q) { p.push(likeOf(lp.q)); where.push(`(p.title ilike $${p.length} or p.content::text ilike $${p.length})`); }
  const w = `${where.join(" and ")} ${mine}`;
  const order = { title: "p.title", author: "u.name", date: "p.created_at", comments: "comments" }[lp.sort];
  const n = (await db.query<{ n: number }>(`select count(*)::int n from posts p where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select p.id, p.title, p.slug, p.status, u.name as author, p.author_id, p.created_at, p.updated_at, p.published_at, p.publish_at, p.comments_open,
      (select count(*) from comments c where c.post_id = p.id and c.status='approved')::int comments,
      (select string_agg(t.name, ', ') from object_terms o join terms t on t.id = o.term_id where o.object_type='post' and o.object_id = p.id::text and t.taxonomy = 'post_category') cats,
      (select title from posts pp where pp.id = p.parent_id) parent_title
    from posts p left join users u on u.id = p.author_id where ${w} order by ${order} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  const cats = type === "post" ? (await db.query<{ id: number; name: string }>("select id, name from terms where taxonomy = 'post_category' order by name")).rows : [];
  const authors = caps.includes("edit_others_posts") ? (await db.query<{ id: string; name: string }>("select id, name from users where trashed_at is null and role <> 'customer' order by name")).rows : [];
  const trash = lp.status === "trash";
  const tabs = [{ key: "all", label: "All", count: total }, { key: "mine", label: "Mine", count: mineN }, ...["published", "draft", "pending", "scheduled", "private"].filter((s) => counts[s]).map((s) => ({ key: s, label: s[0].toUpperCase() + s.slice(1), count: counts[s] })), ...(counts.trash ? [{ key: "trash", label: "Trash", count: counts.trash }] : [])];
  const bulkOps = trash ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }]
    : [...(caps.includes("publish_posts") ? [{ value: "publish", label: "Publish" }, { value: "private", label: "Make private" }] : []), { value: "draft", label: "Switch to draft" }, { value: "comments_on", label: "Allow comments" }, { value: "comments_off", label: "Disallow comments" }, ...(type === "post" ? [{ value: "category", label: "Add to category…" }, { value: "tag", label: "Add tag…" }] : []), { value: "trash", label: "Move to Trash" }];
  const here = `${base}?status=${lp.status}`;
  return (
    <div>
      <PageHead title={label} add={{ href: `${base}/new` }} />
      <Notice sp={sp} />
      <DataTable<Row> base={base} lp={lp} rows={rows} total={n} rowId={(r) => r.id} screen={screen} hidden={screenPrefs(user, screen).hidden} searchPlaceholder={`Search ${label.toLowerCase()}`} hiddenParams={{ cat, author }} formFields={{ type }} tabs={tabs}
        filters={<>{cats.length > 0 && <select name="cat" defaultValue={cat} className={field} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          {authors.length > 0 && <select name="author" defaultValue={author} className={field} aria-label="Author"><option value="">All authors</option>{authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}</>}
        bulk={{ action: bulkPosts, ops: bulkOps, arg: type === "post" ? { placeholder: "Category / tag name (for add…)" } : undefined }}
        cols={[
          { key: "title", label: "Title", sort: "title", fixed: true, render: (r) => (
            <div>
              <Link href={`${base}/${r.id}`} className="font-semibold text-navy-900 hover:underline">{r.title || "(no title)"}</Link>
              {r.status !== "published" && <span className="ml-1 text-ink-600">— {r.status}</span>}
              <RowActions>
                <Link href={`${base}/${r.id}`}>Edit</Link>
                <QuickEdit>
                  <form action={quickEditPost} className="grid gap-2 sm:grid-cols-3"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="type" value={type} /><input type="hidden" name="back" value={here} />
                    <Field label="Title"><input name="title" defaultValue={r.title} className={input} /></Field><Field label="Slug"><input name="slug" defaultValue={r.slug} className={input} /></Field>
                    <Field label="Status"><select name="status" defaultValue={r.status === "scheduled" ? "draft" : r.status} className={input}>{["draft", "pending", "published", "private"].map((s) => <option key={s}>{s}</option>)}</select></Field><div><button className={btn}>Update</button></div></form>
                </QuickEdit>
                {trash ? (<><PostBtn id={r.id} type={type} act="restore" label="Restore" back={here} /><PostBtn id={r.id} type={type} act="delete" label="Delete permanently" back={here} /></>) : (<><PostBtn id={r.id} type={type} act="duplicate" label="Duplicate" back={here} /><PostBtn id={r.id} type={type} act="trash" label="Trash" back={here} />{r.status === "published" && <a href={type === "page" ? `/${r.slug}` : `/blog/${r.slug}`} target="_blank" rel="noreferrer">View</a>}</>)}
              </RowActions>
            </div>) },
          { key: "author", label: "Author", sort: "author", render: (r) => r.author ?? "-" },
          ...(type === "post" ? [{ key: "cats", label: "Categories", render: (r: Row) => r.cats ?? "-" }] : [{ key: "parent", label: "Parent", render: (r: Row) => r.parent_title ?? "-" }]),
          { key: "comments", label: "Comments", sort: "comments", render: (r) => (r.comments_open ? r.comments : <span title="Closed">✕ {r.comments}</span>) },
          { key: "date", label: "Date", sort: "date", render: (r) => <span className="text-xs">{r.status === "published" ? "Published" : r.status === "scheduled" ? "Scheduled" : "Last modified"}<br />{when(r.status === "published" ? (r.published_at ?? r.created_at) : r.status === "scheduled" ? (r.publish_at ?? r.created_at) : r.updated_at)}</span> },
        ]} />
    </div>
  );
}

function PostBtn({ id, type, act, label, back }: { id: number; type: PostType; act: string; label: string; back: string }) {
  return <form action={postRowAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="type" value={type} /><input type="hidden" name="act" value={act} /><input type="hidden" name="back" value={back} /><button type="submit">{label}</button></form>;
}

/** Simple LCS line diff between two texts. */
function diffLines(a: string[], b: string[]) {
  const m = a.length, n = b.length, dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { t: " " | "-" | "+"; s: string }[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) { if (a[i] === b[j]) { out.push({ t: " ", s: a[i] }); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "-", s: a[i++] }); else out.push({ t: "+", s: b[j++] }); }
  while (i < m) out.push({ t: "-", s: a[i++] });
  while (j < n) out.push({ t: "+", s: b[j++] });
  return out;
}
const linesOf = (title: string, blocks: Parameters<typeof blocksText>[0]) => [`# ${title}`, ...blocks.map((b) => blocksText([b])).filter(Boolean)];

export async function PostEditor({ type, id, sp }: { type: PostType; id?: number; sp: SP }) {
  const user = await requireStaff(capFor(type));
  const caps = await capsOf(user.role);
  const post = id ? await getPost(id) : null;
  if (id && !post) notFound();
  if (post && post.author_id !== user.id && !caps.includes("edit_others_posts")) notFound();
  const db = await getDb();
  const lock = post ? await takeLock(post.id, user) : { lockedBy: null };
  const base = type === "page" ? "/admin/pages" : "/admin/posts";
  const cats = type === "post" ? (await db.query<{ id: number; name: string }>("select id, name from terms where taxonomy = 'post_category' order by name")).rows : [];
  const chosen = post && type === "post" ? new Set(await termNames("post", String(post.id), "post_category")) : new Set<string>();
  const tags = post && type === "post" ? (await termNames("post", String(post.id), "post_tag")).join(", ") : "";
  const parents = type === "page" ? (await db.query<{ id: number; title: string }>("select id, title from posts where type='page' and status <> 'trash' and ($1::bigint is null or id <> $1) order by title", [post?.id ?? null])).rows : [];
  const authors = caps.includes("edit_others_posts") ? (await db.query<{ id: string; name: string }>("select id, name from users where trashed_at is null and role <> 'customer' order by name")).rows : [];
  const revs = post ? (await db.query<{ id: number; title: string; created_at: Date; autosave: boolean; user: string | null }>("select r.id, r.title, r.created_at, r.autosave, u.name as user from revisions r left join users u on u.id = r.user_id where r.post_id = $1 order by r.created_at desc limit 30", [post.id])).rows : [];
  const revId = Number(one(sp.rev)) || 0;
  const rev = revId && post ? (await db.query<{ title: string; content: Parameters<typeof blocksText>[0] }>("select title, content from revisions where id = $1 and post_id = $2", [revId, post.id])).rows[0] : null;
  const canPublish = caps.includes("publish_posts");
  const url = `${type === "page" ? "" : "/blog"}/${post?.slug ?? "slug"}`;
  return (
    <div>
      <PageHead title={post ? `Edit ${type}` : `Add ${type}`} add={post ? { href: `${base}/new`, label: "Add new" } : undefined}>
        {post?.status === "published" && <a className={btnGhost} href={url} target="_blank" rel="noreferrer">View</a>}
        {post && <a className={btnGhost} href={`${url}?preview=1`} target="_blank" rel="noreferrer">Preview</a>}
      </PageHead>
      <Notice sp={sp} />
      {lock.lockedBy && <div role="alert" className="mb-4 rounded-[10px] border border-amber-400/50 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">{lock.lockedBy} is currently editing this {type}. Saving may overwrite their changes.</div>}
      <form action={savePostAction} className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <input type="hidden" name="id" value={post?.id ?? ""} /><input type="hidden" name="type" value={type} />
        <div className="space-y-5">
          <input name="title" defaultValue={post?.title ?? ""} placeholder="Add title" className="h-12 w-full rounded-[10px] border border-line px-3 text-xl font-bold focus:border-navy-700 focus:outline-none" aria-label="Title" />
          <p className="text-sm text-ink-600">Permalink: <span className="font-mono">{type === "page" ? "/" : "/blog/"}</span><input name="slug" defaultValue={post?.slug ?? ""} placeholder="auto-generated" className="ml-1 h-7 rounded border border-line px-1 font-mono text-sm" aria-label="Slug" /></p>
          <BlockEditor name="blocks" initial={post?.content ?? []} allowHtml={caps.includes("settings")} />
          <Card title="Excerpt"><textarea name="excerpt" rows={3} defaultValue={post?.excerpt ?? ""} className={textarea} placeholder="Optional summary shown in listings and search results" /></Card>
          <Card title="SEO"><SeoPanel seo={post?.seo ?? {}} fallbackTitle={post?.title ?? ""} fallbackDesc={post?.excerpt ?? ""} url={`https://blanklabels.com${url}`} content={post ? blocksText(post.content) : ""} /></Card>
          {post && (
            <Card title="Revisions">
              {revs.length === 0 ? <p className="text-sm text-ink-600">No revisions yet.</p> : <ul className="space-y-1 text-sm">{revs.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2"><span>{when(r.created_at)} by {r.user ?? "system"}{r.autosave ? " (autosave)" : ""}</span><Link className="text-navy-700 hover:underline" href={`${base}/${post.id}?rev=${r.id}`}>Compare</Link></li>)}</ul>}
              {rev && (
                <div className="mt-4 rounded-[10px] border border-line p-3 text-sm">
                  <p className="mb-2 font-semibold">Revision vs current</p>
                  <pre className="whitespace-pre-wrap font-sans">{diffLines(linesOf(rev.title, rev.content), linesOf(post.title, post.content)).map((d, i) => <span key={i} className={d.t === "+" ? "block bg-teal-600/10" : d.t === "-" ? "block bg-danger/10 line-through" : "block"}>{d.t} {d.s}</span>)}</pre>
                  <button formAction={restoreRevision} name="rev" value={revId} className={`${btnGhost} mt-2`}>Restore this revision</button>
                </div>
              )}
            </Card>
          )}
        </div>
        <div className="space-y-5">
          <Card title="Publish">
            <div className="space-y-3 text-sm">
              <Field label="Status"><select name="status" defaultValue={post?.status ?? "draft"} className={input}><option value="draft">Draft</option><option value="pending">Pending review</option>{canPublish && <><option value="published">Published</option><option value="scheduled">Scheduled</option><option value="private">Private</option></>}</select></Field>
              {canPublish && <Field label="Schedule for" hint="Used with status Scheduled"><input type="datetime-local" name="publish_at" defaultValue={dtl(post?.publish_at ?? null)} className={input} /></Field>}
              <Field label="Password (optional)"><input name="password" defaultValue={post?.password ?? ""} className={input} autoComplete="off" /></Field>
              {type === "post" && <label className="flex items-center gap-2"><input type="checkbox" name="sticky" defaultChecked={post?.sticky} /> Stick to the top of the blog</label>}
              <label className="flex items-center gap-2"><input type="checkbox" name="comments" defaultChecked={post?.comments_open ?? true} /> Allow comments</label>
              {authors.length > 0 && <Field label="Author"><select name="author" defaultValue={post?.author_id ?? user.id} className={input}>{authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
              <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                <button name="intent" value="draft" className={btnGhost}>Save draft</button>
                {canPublish ? <button name="intent" value="publish" className={btn}>{post?.status === "published" ? "Update" : "Publish"}</button> : <button name="intent" value="review" className={btn}>Submit for review</button>}
                <button name="intent" value="" className="hidden" aria-hidden tabIndex={-1} />
              </div>
              {post && <Autosave postId={post.id} />}
            </div>
          </Card>
          {type === "post" && (<>
            <Card title="Categories"><div className="max-h-44 space-y-1 overflow-auto text-sm">{cats.map((c) => <label key={c.id} className="flex items-center gap-2"><input type="checkbox" name="cats" value={c.name} defaultChecked={chosen.has(c.name)} /> {c.name}</label>)}</div><input name="newcats" placeholder="New categories, comma-separated" className={`${input} mt-2`} /></Card>
            <Card title="Tags"><input name="tags" defaultValue={tags} placeholder="Comma-separated" className={input} /></Card>
          </>)}
          {type === "page" && (
            <Card title="Page attributes"><div className="space-y-3">
              <Field label="Parent"><select name="parent" defaultValue={post?.parent_id ?? ""} className={input}><option value="">(no parent)</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
              <Field label="Template"><select name="template" defaultValue={post?.template ?? "default"} className={input}><option value="default">Default</option><option value="full">Full width</option></select></Field>
              <Field label="Order"><input type="number" name="order" defaultValue={post?.menu_order ?? 0} className={input} /></Field></div></Card>
          )}
          <Card title="Featured image"><MediaPick name="featured" value={post?.featured_id ?? null} label="" /></Card>
        </div>
      </form>
    </div>
  );
}
