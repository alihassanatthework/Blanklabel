"use server";

import { can, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, idsFrom, str } from "@/lib/server/kit";
import { sourceOf } from "@/lib/server/trash";

/** Restore or permanently delete. Values are "type:id". */
export async function trashBulk(fd: FormData) {
  const user = await requireStaff("dashboard");
  const op = str(fd, "op", 20);
  const items = idsFrom(fd).map((v) => { const i = v.indexOf(":"); return [v.slice(0, i), v.slice(i + 1)] as const; });
  if (!items.length || !op) flash("/admin/trash", "Select items and an action.", "warn");
  const db = await getDb();
  let n = 0;
  for (const [type, id] of items) {
    const s = sourceOf(type);
    if (!s || !(await can(user, s.cap))) continue;
    const key = s.key === "coupon" ? "code" : s.table === "products" ? "id" : "id";
    const cast = s.id.endsWith("::text") ? "::bigint" : "";
    if (op === "restore") await db.query(`update ${s.table} set ${s.restore} where ${key} = $1${cast} and ${s.where}`, [cast ? Number(id) : id]);
    else if (op === "delete") await db.query(`delete from ${s.table} where ${key} = $1${cast} and ${s.where}`, [cast ? Number(id) : id]);
    n++;
  }
  await audit(user.id, `trash.${op}`, "trash", null, { items: items.map((i) => i.join(":")) });
  flash("/admin/trash", `${n} item(s) ${op === "restore" ? "restored" : "deleted permanently"}.`);
}

export async function emptyTrash(fd: FormData) {
  const user = await requireStaff("dashboard");
  const only = str(fd, "type", 20);
  const db = await getDb();
  let n = 0;
  const { TRASH_SOURCES } = await import("@/lib/server/trash");
  for (const s of TRASH_SOURCES) {
    if ((only && s.key !== only) || !(await can(user, s.cap)) || s.key === "order") continue;
    n += (await db.query(`delete from ${s.table} where ${s.where}`)).rowCount;
  }
  await audit(user.id, "trash.empty", "trash", null, { only });
  flash("/admin/trash", `Emptied the trash (${n} items).`);
}
