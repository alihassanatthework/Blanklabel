"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/server/auth";
import { setPref } from "@/lib/server/kit";

/** Screen Options: per-admin column visibility and items per page, saved to the admin's preferences. */
export async function saveScreenOptions(fd: FormData) {
  const user = await requireStaff("dashboard");
  const screen = String(fd.get("screen") ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40);
  if (!screen) return;
  const shown = new Set(fd.getAll("show").map(String));
  const all = String(fd.get("cols") ?? "");
  void all;
  const perPage = Math.min(200, Math.max(5, Math.trunc(Number(fd.get("perPage"))) || 20));
  // Hidden = every non-fixed column that was not ticked. The form lists only hideable columns, so derive from the checkboxes' siblings.
  const hideable = fd.getAll("hideable").map(String);
  const hidden = hideable.filter((k) => !shown.has(k));
  await setPref(user.id, `screen_${screen}`, { perPage, hidden });
  const back = String(fd.get("back") ?? "/admin");
  redirect(back.startsWith("/admin") ? back : "/admin");
}
