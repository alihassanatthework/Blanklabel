import Link from "next/link";
import { Card, Field, Notice, PageHead, btn, input, textarea } from "@/components/admin/kit";
import { MediaPick } from "@/components/admin/MediaPick";
import { categories } from "@/lib/data/categories";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { saveCategoryMeta } from "./actions";

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("products");
  const db = await getDb();
  const counts = Object.fromEntries((await db.query<{ category_id: string; n: number }>("select category_id, count(*)::int as n from products where status <> 'trash' group by 1")).rows.map((r) => [r.category_id, r.n]));
  const meta = new Map((await db.query<{ slug: string; description: string; image_id: number | null; sort: number }>("select slug, description, image_id, sort from terms where taxonomy = 'product_cat'")).rows.map((r) => [r.slug, r]));
  const rows = categories.map((c) => ({ ...c, count: c.isGroup ? categories.filter((x) => x.parentId === c.id).reduce((n, x) => n + (counts[x.id] ?? 0), 0) : (counts[c.id] ?? 0) }));
  return (
    <div className="max-w-4xl">
      <PageHead title="Product categories" />
      <Notice sp={await searchParams} />
      <p className="mb-4 text-sm text-ink-600">The category tree (Fanfold, Rolls, Sheets…) drives the shop navigation and URLs, so it is edited in the site code. Here you can set each category&apos;s image, extra description and display order.</p>
      <div className="space-y-3">
        {rows.map((c) => {
          const m = meta.get(c.id);
          return (
            <Card key={c.id}>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="text-navy-900">{c.parentId ? "— " : ""}{c.name}</strong> <span className="text-xs text-ink-600">/{c.path.join("/")} · {c.count} products</span></div>
                <Link href={`/shop/${c.path.join("/")}`} target="_blank" className="text-sm text-navy-700 hover:underline">View</Link></div>
              <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-navy-700">Edit details</summary>
                <form action={saveCategoryMeta} className="mt-3 grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={c.id} />
                  <Field label="Extra description" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={m?.description ?? ""} className={textarea} /></Field>
                  <MediaPick name="image_id" value={m?.image_id ?? null} label="Category image" />
                  <Field label="Display order"><input name="sort" type="number" defaultValue={m?.sort ?? c.order} className={input} /></Field>
                  <button className={btn + " w-fit"}>Save</button></form></details>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
