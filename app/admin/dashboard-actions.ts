"use server";

import { DASH_WIDGETS } from "@/lib/admin/dash-widgets";
import { revalidatePath } from "next/cache";
import { capsOf, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { flash, setPref, str } from "@/lib/server/kit";
import { savePost } from "@/lib/server/posts";

export async function saveDashboardLayout(fd: FormData) {
  const user = await requireStaff("dashboard");
  const order = fd.getAll("order").map(String).filter((w) => DASH_WIDGETS.includes(w));
  const rank = DASH_WIDGETS.map((w) => ({ w, n: Number(fd.get(`pos_${w}`)) || 99 })).sort((a, b) => a.n - b.n).map((x) => x.w);
  const shown = new Set(order);
  await setPref(user.id, "dashboard", { hidden: DASH_WIDGETS.filter((w) => !shown.has(w)), order: rank });
  revalidatePath("/admin");
  flash("/admin", "Dashboard layout saved.");
}
export async function quickDraft(fd: FormData) {
  const user = await requireStaff("posts");
  const title = str(fd, "title", 300), body = str(fd, "body", 5000);
  if (!title && !body) flash("/admin", "Enter a title or some content.", "warn");
  const r = await savePost({ type: "post", title: title || "Untitled draft", blocks: body ? [{ type: "paragraph", text: body }] : [], excerpt: "", featuredId: null, status: "draft", publishAt: null, password: null, sticky: false, commentsOpen: true, parentId: null, template: "default", menuOrder: 0, seo: {}, categories: [], tags: [] }, user);
  void capsOf; void getDb;
  flash("/admin", `Draft saved. Open it from Posts (#${r.id}).`);
}
