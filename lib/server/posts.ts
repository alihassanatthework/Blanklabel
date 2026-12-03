import "server-only";
import { capsOf, type SessionUser } from "./auth";
import { getDb, type Queryable } from "./db";
import { type Block, blocksText, sanitizeBlocks } from "@/lib/blocks";
import { syncTerms } from "./products";
import { slugify } from "./kit";

export type PostType = "post" | "page";
export interface PostRow {
  id: number; type: PostType; title: string; slug: string; content: Block[]; excerpt: string; featured_id: number | null; author_id: string | null; status: string;
  password: string | null; sticky: boolean; comments_open: boolean; parent_id: number | null; template: string; menu_order: number; seo: { title?: string; description?: string; noindex?: boolean; canonical?: string; og?: string };
  publish_at: Date | null; published_at: Date | null; lock_user: string | null; lock_at: Date | null; trashed_at: Date | null; created_at: Date; updated_at: Date;
}
export const capFor = (t: PostType) => (t === "page" ? "pages" : "posts");
export const LOCK_SECONDS = 150;

export async function getPost(id: number, q?: Queryable): Promise<PostRow | null> {
  const db = q ?? (await getDb());
  return (await db.query<PostRow>("select * from posts where id = $1", [id])).rows[0] ?? null;
}

async function uniquePostSlug(q: Queryable, type: PostType, base: string, id?: number) {
  let slug = slugify(base);
  for (let i = 2; i < 100; i++) {
    const r = await q.query("select 1 from posts where type = $1 and slug = $2 and ($3::bigint is null or id <> $3)", [type, slug, id ?? null]);
    if (!r.rows[0]) return slug;
    slug = `${slugify(base)}-${i}`;
  }
  return `${slugify(base)}-${Date.now()}`;
}

export interface SaveInput {
  id?: number; type: PostType; title: string; slug?: string; blocks: unknown; excerpt: string; featuredId: number | null; status: string; publishAt: Date | null; password: string | null;
  sticky: boolean; commentsOpen: boolean; parentId: number | null; template: string; menuOrder: number; seo: PostRow["seo"]; categories: string[]; tags: string[]; authorId?: string | null;
}

/** Create/update with capability rules: contributors can only submit for review; others publish. Records a revision when content changed. */
export async function savePost(input: SaveInput, user: SessionUser): Promise<{ id: number; error?: string }> {
  const db = await getDb();
  const caps = await capsOf(user.role);
  const has = (c: string) => caps.includes(c);
  const canPublish = has("publish_posts");
  const existing = input.id ? await getPost(input.id) : null;
  if (input.id && !existing) return { id: 0, error: "That item no longer exists." };
  if (existing && existing.author_id !== user.id && !has("edit_others_posts")) return { id: existing.id, error: "You can only edit your own posts." };
  let status = input.status;
  if (!["draft", "pending", "scheduled", "published", "private", "trash"].includes(status)) status = "draft";
  if (!canPublish && (status === "published" || status === "scheduled" || status === "private")) status = "pending";
  if (status === "scheduled" && (!input.publishAt || input.publishAt.getTime() <= Date.now())) status = input.publishAt ? "published" : "draft";
  const blocks = sanitizeBlocks(input.blocks, has("settings"));
  const title = input.title.trim().slice(0, 300);
  const row = await db.tx(async (t) => {
    const slug = await uniquePostSlug(t, input.type, input.slug || title || "untitled", existing?.id);
    const publishedAt = status === "published" ? (existing?.published_at ?? new Date()) : existing?.published_at ?? null;
    const args = [input.type, title, slug, JSON.stringify(blocks), input.excerpt.slice(0, 600), input.featuredId, status, input.password || null, input.sticky, input.commentsOpen, input.parentId, input.template.slice(0, 40) || "default", input.menuOrder, JSON.stringify(input.seo), status === "scheduled" ? input.publishAt : null, publishedAt];
    if (existing) {
      await t.query(`update posts set type=$2, title=$3, slug=$4, content=$5::jsonb, excerpt=$6, featured_id=$7, status=$8, password=$9, sticky=$10, comments_open=$11, parent_id=$12, template=$13, menu_order=$14, seo=$15::jsonb, publish_at=$16, published_at=$17, updated_at=now(), trashed_at = case when $8 = 'trash' then coalesce(trashed_at, now()) else null end ${input.authorId && has("edit_others_posts") ? ", author_id = $18" : ""} where id=$1`, [existing.id, ...args, ...(input.authorId && has("edit_others_posts") ? [input.authorId] : [])]);
      return existing.id;
    }
    const r = await t.query<{ id: number }>(`insert into posts(type, title, slug, content, excerpt, featured_id, status, password, sticky, comments_open, parent_id, template, menu_order, seo, publish_at, published_at, author_id) values($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16,$17) returning id`, [...args, user.id]);
    return r.rows[0].id;
  });
  const changed = !existing || existing.title !== title || JSON.stringify(existing.content) !== JSON.stringify(blocks) || existing.excerpt !== input.excerpt;
  if (changed) {
    await db.query("insert into revisions(post_id, user_id, title, content, excerpt) values($1,$2,$3,$4::jsonb,$5)", [row, user.id, title, JSON.stringify(blocks), input.excerpt]);
    await db.query("delete from revisions where post_id = $1 and autosave = true", [row]);
    await db.query("delete from revisions where id in (select id from revisions where post_id = $1 and autosave = false order by created_at desc offset 50)", [row]);
  }
  if (input.type === "post") {
    await syncTerms("post", String(row), "post_category", input.categories, db);
    await syncTerms("post", String(row), "post_tag", input.tags, db);
  }
  return { id: row };
}

/** Publish scheduled posts whose time has come (called by the cron job and by admin page loads). */
export async function runPostSchedule(): Promise<number> {
  const db = await getDb();
  const r = await db.query("update posts set status = 'published', published_at = now(), publish_at = null where status = 'scheduled' and publish_at <= now()");
  return r.rowCount;
}

/** Post lock (like WordPress "X is currently editing"). Returns the other user's name if someone else holds a fresh lock. */
export async function takeLock(postId: number, user: SessionUser): Promise<{ lockedBy: string | null }> {
  const db = await getDb();
  const { rows } = await db.query<{ lock_user: string | null; lock_at: Date | null; name: string | null }>("select p.lock_user, p.lock_at, u.name from posts p left join users u on u.id = p.lock_user where p.id = $1", [postId]);
  const r = rows[0];
  if (r?.lock_user && r.lock_user !== user.id && r.lock_at && Date.now() - new Date(r.lock_at).getTime() < LOCK_SECONDS * 1000) return { lockedBy: r.name ?? "another user" };
  await db.query("update posts set lock_user = $2, lock_at = now() where id = $1", [postId, user.id]);
  return { lockedBy: null };
}

export const excerptOf = (p: Pick<PostRow, "excerpt" | "content">) => p.excerpt || blocksText(p.content).slice(0, 180);
