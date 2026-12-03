import { NextResponse } from "next/server";
import { getCurrentUser, capsOf } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { sameOrigin } from "@/lib/server/http";
import { getPost, takeLock } from "@/lib/server/posts";
import { sanitizeBlocks } from "@/lib/blocks";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !sameOrigin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const caps = await capsOf(user.role);
  const b = (await req.json().catch(() => null)) as { id?: number; title?: string; blocks?: string; excerpt?: string; save?: boolean } | null;
  const post = b?.id ? await getPost(Number(b.id)) : null;
  if (!post || !(caps.includes(post.type === "page" ? "pages" : "posts")) || (post.author_id !== user.id && !caps.includes("edit_others_posts"))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { lockedBy } = await takeLock(post.id, user);
  if (lockedBy || !b?.save) return NextResponse.json({ lockedBy, saved: false });
  let blocks: unknown = [];
  try { blocks = JSON.parse(String(b.blocks ?? "[]")); } catch { /* ignore */ }
  const db = await getDb();
  await db.query("delete from revisions where post_id = $1 and autosave = true and user_id = $2", [post.id, user.id]);
  await db.query("insert into revisions(post_id, user_id, title, content, excerpt, autosave) values($1,$2,$3,$4::jsonb,$5,true)", [post.id, user.id, String(b.title ?? "").slice(0, 300), JSON.stringify(sanitizeBlocks(blocks, caps.includes("settings"))), String(b.excerpt ?? "").slice(0, 600)]);
  return NextResponse.json({ saved: true, lockedBy: null });
}
