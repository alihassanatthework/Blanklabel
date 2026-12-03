"use server";

import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, numIds, str } from "@/lib/server/kit";

const BACK = "/admin/comments";
const back = (fd: FormData) => (str(fd, "back", 300).startsWith("/admin") ? str(fd, "back", 300) : BACK);
export async function bulkComments(fd: FormData) {
  const user = await requireStaff("comments");
  const op = str(fd, "op"), ids = numIds(fd), to = back(fd);
  if (!ids.length) flash(to, "Select at least one comment.", "warn");
  const sql: Record<string, string> = { approve: "update comments set status='approved' where id = any($1::bigint[])", unapprove: "update comments set status='pending' where id = any($1::bigint[])", spam: "update comments set status='spam' where id = any($1::bigint[])", trash: "update comments set status='trash' where id = any($1::bigint[])", restore: "update comments set status='pending' where id = any($1::bigint[]) and status in ('trash','spam')", delete: "delete from comments where id = any($1::bigint[]) and status in ('trash','spam')" };
  if (!sql[op]) flash(to, "Choose an action.", "warn");
  const r = await (await getDb()).query(sql[op], [ids]);
  await audit(user.id, `comment.${op}`, "comment", ids.join(","));
  flash(to, `${r.rowCount} comment(s) updated.`);
}
export async function replyComment(fd: FormData) {
  const user = await requireStaff("comments");
  const id = Number(str(fd, "id")), content = str(fd, "content", 4000), to = back(fd);
  if (content.length < 2) flash(to, "Write a reply first.", "warn");
  const db = await getDb();
  const c = (await db.query<{ post_id: number }>("select post_id from comments where id = $1", [id])).rows[0];
  if (!c) flash(to, "Comment not found.", "error");
  await db.query("insert into comments(post_id, parent_id, author, email, content, user_id, status) values($1,$2,$3,$4,$5,$6,'approved')", [c!.post_id, id, user.name, user.email, content, user.id]);
  await db.query("update comments set status = 'approved' where id = $1 and status = 'pending'", [id]);
  flash(to, "Reply posted.");
}
export async function editComment(fd: FormData) {
  await requireStaff("comments");
  await (await getDb()).query("update comments set content = $2, author = $3 where id = $1", [Number(str(fd, "id")), str(fd, "content", 4000), str(fd, "author", 80)]);
  flash(back(fd), "Comment updated.");
}
