"use server";

import { categoryById } from "@/lib/data/categories";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { flash, str } from "@/lib/server/kit";

export async function saveCategoryMeta(fd: FormData) {
  const user = await requireStaff("products");
  const id = str(fd, "id", 60);
  const c = categoryById(id);
  if (!c) flash("/admin/products/categories", "Unknown category.", "error");
  const db = await getDb();
  await db.query(
    `insert into terms(taxonomy, name, slug, description, image_id, sort) values('product_cat',$1,$2,$3,$4,$5)
     on conflict (taxonomy, slug) do update set description = excluded.description, image_id = excluded.image_id, sort = excluded.sort`,
    [c.name, id, str(fd, "description", 1000), Number(fd.get("image_id")) || null, Math.trunc(Number(fd.get("sort")) || 0)],
  );
  await audit(user.id, "category.update", "category", id);
  flash("/admin/products/categories", "Category saved.");
}
