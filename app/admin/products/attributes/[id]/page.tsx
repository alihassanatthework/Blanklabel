import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Field, Notice, PageHead, btn, btnGhost, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { bulkTerms, moveTerm, saveTerm } from "../../../terms-actions";

export default async function AttrTerms({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("products");
  const id = Number((await params).id);
  const db = await getDb();
  const attr = (await db.query<{ name: string }>("select name from terms where id = $1 and taxonomy = 'attribute'", [id])).rows[0];
  if (!attr) notFound();
  const terms = (await db.query<{ id: number; name: string; slug: string }>("select id, name, slug from terms where taxonomy = 'attr_term' and parent_id = $1 order by sort, id", [id])).rows;
  const back = `/admin/products/attributes/${id}`;
  return (
    <div className="max-w-3xl">
      <PageHead title={`Terms: ${attr.name}`}><Link href="/admin/products/attributes" className={btnGhost + " inline-flex items-center"}>← Attributes</Link></PageHead>
      <Notice sp={await searchParams} />
      <div className="grid gap-5 md:grid-cols-[260px_1fr]">
        <Card title="Add term"><form action={saveTerm} className="space-y-3"><input type="hidden" name="tax" value="attr_term" /><input type="hidden" name="back" value={back} /><input type="hidden" name="parent_id" value={id} /><Field label="Name"><input name="name" required className={input} /></Field><Field label="Slug"><input name="slug" className={input} /></Field><button className={btn}>Add term</button></form></Card>
        <Card title="Terms (drag order: use arrows)">
          <ul className="divide-y divide-line text-sm">
            {terms.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2">
                <span><strong>{t.name}</strong> <span className="text-ink-600">/{t.slug}</span></span>
                <span className="flex items-center gap-2">
                  {(["up", "down"] as const).map((d) => <form key={d} action={moveTerm}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="dir" value={d} /><input type="hidden" name="back" value={back} /><button aria-label={`Move ${d}`} className={btnGhost}>{d === "up" ? "↑" : "↓"}</button></form>)}
                  <form action={bulkTerms}><input type="hidden" name="tax" value="attr_term" /><input type="hidden" name="back" value={back} /><input type="hidden" name="op" value="delete" /><input type="hidden" name="ids" value={t.id} /><button className="text-danger hover:underline">Delete</button></form>
                </span>
              </li>
            ))}
            {terms.length === 0 && <li className="py-6 text-center text-ink-600">No terms yet.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
