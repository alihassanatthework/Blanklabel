"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { audit } from "@/lib/server/http";
import { flash, str } from "@/lib/server/kit";
import { findGroup, saveGroup } from "@/lib/server/settings-store";

export async function saveSettingsGroup(fd: FormData) {
  const user = await requireStaff("settings");
  const slug = str(fd, "group", 60);
  const g = findGroup(slug);
  const path = `/admin/settings${slug ? `/${slug}` : ""}`;
  if (!g) flash("/admin/settings", "Unknown settings screen.", "error");
  const err = await saveGroup(g!, fd);
  if (err) flash(path, err, "error");
  await audit(user.id, "settings.save", "settings", slug || "general");
  revalidateTag("settings");
  revalidatePath("/", "layout");
  flash(path, "Settings saved.");
}
