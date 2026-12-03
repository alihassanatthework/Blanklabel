"use server";

import { revalidatePath } from "next/cache";
import { capsOf, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, idsFrom, intOr, str } from "@/lib/server/kit";
import { type PostType, capFor, getPost, savePost } from "@/lib/server/posts";
import { syncTerms } from "@/lib/server/products";

const base = (t: PostType) => (t === "page" ? "/admin/pages" : "/admin/posts");
const open = (t: PostType, id: number) => `${base(t)}/${id}`;

export async function savePostAction(fd: FormData) {
  const type: PostType = str(fd, "type") === "page" ? "page" : "post";
  const user = await requireStaff(capFor(type));
  const id = Number(str(fd, "id")) || undefined;
  let blocks: unknown = [];
  try { blocks = JSON.parse(String(fd.get("blocks") ?? "[]")); } catch { flash(id ? open(type, id) : `${base(type)}/new`, "The content could not be read: nothing was saved.", "error"); }
  const intent = str(fd, "intent");
  let status = str(fd, "status") || "draft";
  if (intent === "publish") status = "published";
  if (intent === "draft") status = "draft";
  if (intent === "review") status = "pending";
  const pa = str(fd, "publish_at");
  const names = (k: string) => str(fd, k, 2000).split(",").map((s) => s.trim()).filter(Boolean);
  const seo: Record<string, unknown> = {};
  for (const k of ["title", "description", "focus", "canonical", "ogTitle", "ogDescription", "ogImage"]) { const v = str(fd, `seo_${k}`, 400); if (v) seo[k] = v; }
  if (bool(fd, "seo_noindex")) seo.noindex = true;
  const r = await savePost({
    id, type, title: str(fd, "title", 300), slug: str(fd, "slug", 200), blocks, excerpt: str(fd, "excerpt", 600), featuredId: Number(fd.get("featured")) || null, status,
    publishAt: pa ? new Date(pa) : null, password: str(fd, "password", 60) || null, sticky: bool(fd, "sticky"), commentsOpen: bool(fd, "comments"), parentId: Number(fd.get("parent")) || null,
    template: str(fd, "template", 40) || "default", menuOrder: intOr(fd, "order"), seo, categories: fd.getAll("cats").map(String).concat(names("newcats")), tags: names("tags"), authorId: str(fd, "author", 40) || null,
  }, user);
  if (r.error) flash(id ? open(type, id) : `${base(type)}/new`, r.error, "error");
  await audit(user.id, `${type}.save`, type, String(r.id), undefined, { status });
  revalidatePath(base(type));
  revalidatePath("/blog"); revalidatePath("/", "layout");
  flash(open(type, r.id), status === "published" ? "Published." : status === "pending" ? "Submitted for review." : status === "scheduled" ? "Scheduled." : "Saved.");
}

export async function bulkPosts(fd: FormData) {
  const type: PostType = str(fd, "type") === "page" ? "page" : "post";
  const user = await requireStaff(capFor(type));
  const caps = await capsOf(user.role);
  const op = str(fd, "op"), ids = idsFrom(fd).map(Number).filter(Boolean), to = str(fd, "back", 300).startsWith("/admin") ? str(fd, "back", 300) : base(type), arg = str(fd, "arg", 100);
  if (!op || !ids.length) flash(to, "Choose an action and at least one item.", "warn");
  const db = await getDb();
  const own = caps.includes("edit_others_posts") ? "" : `and author_id = '${user.id}'`;
  let n = 0;
  const run = async (sql: string, p: unknown[] = []) => { n = (await db.query(`${sql} ${own}`, [ids, ...p])).rowCount; };
  if (op === "publish" && caps.includes("publish_posts")) await run("update posts set status='published', published_at = coalesce(published_at, now()), trashed_at = null where id = any($1::bigint[]) and status <> 'published'");
  else if (op === "draft") await run("update posts set status='draft' where id = any($1::bigint[])");
  else if (op === "private" && caps.includes("publish_posts")) await run("update posts set status='private' where id = any($1::bigint[])");
  else if (op === "trash") await run("update posts set status='trash', trashed_at = now() where id = any($1::bigint[])");
  else if (op === "restore") await run("update posts set status='draft', trashed_at = null where id = any($1::bigint[]) and status='trash'");
  else if (op === "delete") await run("delete from posts where id = any($1::bigint[]) and status='trash'");
  else if (op === "comments_on") await run("update posts set comments_open = true where id = any($1::bigint[])");
  else if (op === "comments_off") await run("update posts set comments_open = false where id = any($1::bigint[])");
  else if ((op === "category" || op === "tag") && arg) { for (const id of ids) { await syncTermsAdd(id, op === "category" ? "post_category" : "post_tag", arg); n++; } }
  else flash(to, "That action isn't available for your role.", "warn");
  await audit(user.id, `${type}.bulk.${op}`, type, ids.join(","));
  revalidatePath(base(type)); revalidatePath("/blog");
  flash(to, `${n} item(s) updated.`);
}

async function syncTermsAdd(id: number, tax: string, name: string) {
  const db = await getDb();
  const cur = (await db.query<{ name: string }>("select t.name from object_terms o join terms t on t.id = o.term_id where o.object_type='post' and o.object_id = $1 and t.taxonomy = $2", [String(id), tax])).rows.map((r) => r.name);
  await syncTerms("post", String(id), tax, [...new Set([...cur, name])], db);
}

export async function quickEditPost(fd: FormData) {
  const type: PostType = str(fd, "type") === "page" ? "page" : "post";
  const user = await requireStaff(capFor(type));
  const id = Number(str(fd, "id")), to = str(fd, "back", 300).startsWith("/admin") ? str(fd, "back", 300) : base(type);
  const p = await getPost(id);
  if (!p) flash(to, "Not found.", "error");
  const caps = await capsOf(user.role);
  if (p!.author_id !== user.id && !caps.includes("edit_others_posts")) flash(to, "You can only edit your own items.", "error");
  const status = ["draft", "pending", "published", "private"].includes(str(fd, "status")) ? str(fd, "status") : p!.status;
  const final = !caps.includes("publish_posts") && (status === "published" || status === "private") ? "pending" : status;
  await (await getDb()).query("update posts set title=$2, slug=$3, status=$4, published_at = case when $4='published' then coalesce(published_at, now()) else published_at end, updated_at=now() where id=$1", [id, str(fd, "title", 300) || p!.title, str(fd, "slug", 200) || p!.slug, final]);
  revalidatePath(base(type)); revalidatePath("/blog");
  flash(to, "Updated.");
}

export async function restoreRevision(fd: FormData) {
  const type: PostType = str(fd, "type") === "page" ? "page" : "post";
  const user = await requireStaff(capFor(type));
  const id = Number(str(fd, "id")), rev = Number(str(fd, "rev"));
  const db = await getDb();
  const r = (await db.query<{ title: string; content: unknown; excerpt: string }>("select title, content, excerpt from revisions where id = $1 and post_id = $2", [rev, id])).rows[0];
  if (!r) flash(open(type, id), "Revision not found.", "error");
  await db.query("update posts set title=$2, content=$3::jsonb, excerpt=$4, updated_at=now() where id=$1", [id, r!.title, JSON.stringify(r!.content), r!.excerpt]);
  await db.query("insert into revisions(post_id, user_id, title, content, excerpt) values($1,$2,$3,$4::jsonb,$5)", [id, user.id, `${r!.title}`, JSON.stringify(r!.content), r!.excerpt]);
  await audit(user.id, "post.revision.restore", type, String(id), undefined, { rev });
  flash(open(type, id), "Revision restored.");
}

export async function postRowAction(fd: FormData) {
  const type: PostType = str(fd, "type") === "page" ? "page" : "post";
  const user = await requireStaff(capFor(type));
  const id = Number(str(fd, "id")), act = str(fd, "act"), to = str(fd, "back", 300).startsWith("/admin") ? str(fd, "back", 300) : base(type);
  const db = await getDb();
  const p = await getPost(id);
  if (!p) flash(to, "Not found.", "error");
  if (act === "duplicate") {
    const copyTitle = `${p!.title} (copy)`;
    const slug = `${p!.slug}-copy-${Date.now() % 100000}`;
    const r = await db.query<{ id: number }>("insert into posts(type, title, slug, content, excerpt, featured_id, status, author_id, comments_open, template, seo) values($1,$2,$3,$4::jsonb,$5,$6,'draft',$7,$8,$9,$10::jsonb) returning id", [p!.type, copyTitle, slug, JSON.stringify(p!.content), p!.excerpt, p!.featured_id, user.id, p!.comments_open, p!.template, JSON.stringify(p!.seo)]);
    flash(open(type, r.rows[0].id), "Duplicated as a draft.");
  }
  if (act === "trash") await db.query("update posts set status='trash', trashed_at=now() where id=$1", [id]);
  if (act === "restore") await db.query("update posts set status='draft', trashed_at=null where id=$1", [id]);
  if (act === "delete") await db.query("delete from posts where id=$1 and status='trash'", [id]);
  revalidatePath(base(type));
  flash(to, "Done.");
}
