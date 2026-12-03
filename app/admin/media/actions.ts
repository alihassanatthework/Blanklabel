"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, numIds, str } from "@/lib/server/kit";
import { mediaUsage } from "@/lib/server/media";

export async function saveMedia(fd: FormData) {
  const user = await requireStaff("media");
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.query("update media set title=$2, alt=$3, caption=$4, description=$5 where id=$1", [id, str(fd, "title", 200), str(fd, "alt", 300), str(fd, "caption", 500), str(fd, "description", 2000)]);
  await audit(user.id, "media.update", "media", String(id));
  flash(`/admin/media/${id}`, "Media updated.");
}

export async function bulkMedia(fd: FormData) {
  const user = await requireStaff("media");
  const ids = numIds(fd);
  const op = str(fd, "op", 20);
  const back = str(fd, "back", 300) || "/admin/media";
  if (!ids.length || !op) flash(back, "Select items and an action.", "warn");
  const db = await getDb();
  if (op === "trash") {
    await db.query("update media set status = 'trash', trashed_at = now() where id = any($1::bigint[])", [ids]);
    await audit(user.id, "media.trash", "media", null, { ids });
    flash(back, `${ids.length} item(s) moved to Trash.`);
  }
  if (op === "restore") {
    await db.query("update media set status = 'active', trashed_at = null where id = any($1::bigint[])", [ids]);
    flash(back, `${ids.length} item(s) restored.`);
  }
  if (op === "delete") {
    const used: number[] = [];
    for (const id of ids) if ((await mediaUsage(id)).length) used.push(id);
    const free = ids.filter((i) => !used.includes(i));
    if (free.length) await db.query("delete from media where id = any($1::bigint[]) and status = 'trash'", [free]);
    await audit(user.id, "media.delete", "media", null, { ids: free });
    revalidatePath("/admin/media");
    flash(back, used.length ? `Deleted ${free.length}. ${used.length} item(s) are still in use and were kept: ${used.join(", ")}.` : `${free.length} item(s) deleted permanently.`, used.length ? "warn" : "ok");
  }
  flash(back, "Unknown action.", "error");
}

export async function trashOne(fd: FormData) {
  const user = await requireStaff("media");
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.query("update media set status = 'trash', trashed_at = now() where id = $1", [id]);
  await audit(user.id, "media.trash", "media", String(id));
  flash("/admin/media", "Moved to Trash.");
}
