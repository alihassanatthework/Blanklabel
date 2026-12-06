"use server";

import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, idsFrom, str } from "@/lib/server/kit";
import { syncRatings } from "@/lib/server/reviews";

const BACK = "/admin/products/reviews";
export async function bulkReviews(fd: FormData) {
  const user = await requireStaff("reviews");
  const ids = idsFrom(fd).map(Number).filter(Boolean), op = str(fd, "op", 12), back = str(fd, "back", 300) || BACK;
  if (!ids.length || !op) flash(back, "Select reviews and an action.", "warn");
  const db = await getDb();
  const products = (await db.query<{ product_id: string }>("select distinct product_id from reviews where id = any($1::bigint[])", [ids])).rows.map((r) => r.product_id);
  if (["approved", "pending", "spam"].includes(op)) await db.query("update reviews set status = $2, trashed_at = null where id = any($1::bigint[])", [ids, op]);
  else if (op === "trash") await db.query("update reviews set status = 'trash', trashed_at = now() where id = any($1::bigint[])", [ids]);
  else if (op === "delete") await db.query("delete from reviews where id = any($1::bigint[]) and status = 'trash'", [ids]);
  else flash(back, "Unknown action.", "error");
  await syncRatings(products);
  await audit(user.id, `review.${op}`, "review", null, { ids });
  flash(back, `${ids.length} review(s) updated.`);
}
export async function replyReview(fd: FormData) {
  const user = await requireStaff("reviews");
  const id = Number(fd.get("id"));
  const db = await getDb();
  const { rows } = await db.query<{ product_id: string }>("update reviews set reply = $2 where id = $1 returning product_id", [id, str(fd, "reply", 2000)]);
  await syncRatings(rows.map((r) => r.product_id));
  await audit(user.id, "review.reply", "review", String(id));
  flash(str(fd, "back", 300) || BACK, "Reply saved.");
}
export async function addReview(fd: FormData) {
  const user = await requireStaff("reviews");
  const rating = Math.min(5, Math.max(1, Math.trunc(Number(fd.get("rating")) || 5)));
  const pid = str(fd, "product_id", 80), author = str(fd, "author", 80);
  if (!pid || !author) flash(BACK, "Choose a product and enter the reviewer's name.", "error");
  const db = await getDb();
  await db.query("insert into reviews(product_id, author, email, rating, body, verified, status) values($1,$2,$3,$4,$5,$6,'approved')", [pid, author, str(fd, "email", 200), rating, str(fd, "body", 4000), fd.get("verified") === "on"]);
  await syncRatings([pid]);
  await audit(user.id, "review.create", "review", null);
  flash(BACK, "Review added.");
}
