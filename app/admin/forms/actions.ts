"use server";

import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, idsFrom, numIds, slugify, str } from "@/lib/server/kit";

export async function saveForm(fd: FormData) {
  const user = await requireStaff("forms");
  const id = str(fd, "id", 20), name = str(fd, "name", 120);
  if (!name) flash(id ? `/admin/forms/${id}` : "/admin/forms/new", "Give the form a name.", "error");
  const fields = [];
  for (let i = 0; i < 20; i++) {
    const label = str(fd, `label${i}`, 80);
    if (!label) continue;
    fields.push({ label, name: slugify(label).replace(/-/g, "_"), type: str(fd, `type${i}`, 12) || "text", required: bool(fd, `req${i}`), options: str(fd, `opts${i}`, 500).split(",").map((s) => s.trim()).filter(Boolean) });
  }
  const notify = str(fd, "notify", 200);
  if (notify && !/^\S+@\S+\.\S+$/.test(notify)) flash(id ? `/admin/forms/${id}` : "/admin/forms/new", "Enter a valid notification email.", "error");
  const db = await getDb();
  const args = [name, JSON.stringify(fields), notify, str(fd, "success", 300) || "Thanks - we received your message.", bool(fd, "active")];
  let fid = id;
  if (id) await db.query("update forms set name=$2, fields=$3::jsonb, notify_email=$4, success_message=$5, active=$6 where id=$1", [id, ...args]);
  else {
    let slug = slugify(name);
    if ((await db.query("select 1 from forms where slug = $1", [slug])).rows[0]) slug += `-${Date.now() % 10000}`;
    fid = String((await db.query<{ id: number }>("insert into forms(name, fields, notify_email, success_message, active, slug) values($1,$2::jsonb,$3,$4,$5,$6) returning id", [...args, slug])).rows[0].id);
  }
  await audit(user.id, "form.save", "form", fid);
  flash(`/admin/forms/${fid}`, "Form saved.");
}
export async function deleteForm(fd: FormData) {
  await requireStaff("forms");
  await (await getDb()).query("delete from forms where id = $1 and slug not in ('quote','sample')", [str(fd, "id")]);
  flash("/admin/forms", "Form deleted (built-in forms cannot be deleted).");
}
export async function bulkSubmissions(fd: FormData) {
  await requireStaff("forms");
  const op = str(fd, "op"), ids = numIds(fd), back = str(fd, "back", 300).startsWith("/admin") ? str(fd, "back", 300) : "/admin/forms/submissions";
  const map: Record<string, string> = { read: "update form_submissions set status='read' where id = any($1::bigint[])", spam: "update form_submissions set status='spam' where id = any($1::bigint[])", trash: "update form_submissions set status='trash' where id = any($1::bigint[])", restore: "update form_submissions set status='read' where id = any($1::bigint[])", delete: "delete from form_submissions where id = any($1::bigint[]) and status='trash'" };
  if (!map[op] || !ids.length) flash(back, "Choose an action and at least one entry.", "warn");
  const r = await (await getDb()).query(map[op], [ids]);
  void idsFrom;
  flash(back, `${r.rowCount} entr${r.rowCount === 1 ? "y" : "ies"} updated.`);
}
