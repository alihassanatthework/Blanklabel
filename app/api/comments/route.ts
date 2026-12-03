import { NextResponse } from "next/server";
import { z } from "zod";
import { classifyComment } from "@/lib/server/comments";
import { DISCUSSION_DEFAULTS, cfg } from "@/lib/server/config";
import { getDb } from "@/lib/server/db";
import { sendStaffNotice } from "@/lib/server/email";
import { clientIp, fail, parseBody, rateLimit, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";
const schema = z.object({ postId: z.coerce.number().int().positive(), parentId: z.coerce.number().int().positive().optional().nullable(), author: z.string().trim().min(1).max(80), email: z.string().trim().max(200).optional().default(""), content: z.string().trim().min(2).max(4000), website: z.string().max(0).optional() });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const ip = clientIp(req);
  if (!(await rateLimit(`comment:${ip}`, 6, 3600))) return fail(429, "You're commenting too fast. Please try again later.");
  const p = await parseBody(req, schema);
  if ("res" in p) return p.res;
  const d = p.data;
  if (d.website) return NextResponse.json({ ok: true, status: "pending" });
  const s = await cfg("discussion", DISCUSSION_DEFAULTS);
  if (s.requireNameEmail && !/^\S+@\S+\.\S+$/.test(d.email)) return fail(422, "Enter a valid email address.");
  const db = await getDb();
  const post = (await db.query<{ id: number; title: string; comments_open: boolean; published_at: Date | null; status: string }>("select id, title, comments_open, published_at, status from posts where id = $1", [d.postId])).rows[0];
  if (!post || post.status !== "published" || !s.allowComments || !post.comments_open) return fail(403, "Comments are closed.");
  if (s.closeAfterDays > 0 && post.published_at && Date.now() - new Date(post.published_at).getTime() > s.closeAfterDays * 86400000) return fail(403, "Comments are closed on older posts.");
  const status = await classifyComment(d.author, d.email, d.content);
  await db.query("insert into comments(post_id, parent_id, author, email, content, status, ip, user_agent) values($1,$2,$3,$4,$5,$6,$7,$8)", [d.postId, d.parentId ?? null, d.author, d.email, d.content, status, ip, req.headers.get("user-agent")?.slice(0, 300) ?? null]);
  if ((status === "pending" && s.emailOnHeld) || (status === "approved" && s.emailOnComment)) await sendStaffNotice(`${status === "pending" ? "Comment awaiting moderation" : "New comment"}: ${post.title}`, `${d.author} <${d.email}>\n\n${d.content}`);
  return NextResponse.json({ ok: true, status });
}
