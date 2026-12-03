import Link from "next/link";
import { Card, DataTable, Field, Notice, PageHead, QuickEdit, RowActions, btn, input, textarea } from "@/components/admin/kit";
import { MediaPick } from "@/components/admin/MediaPick";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, screenPrefs, type SP } from "@/lib/server/kit";
import type { SessionUser } from "@/lib/server/auth";
import { bulkTerms, saveTerm } from "@/app/admin/terms-actions";

interface T { id: number; name: string; slug: string; description: string; parent_id: number | null; image_id: number | null; count: number; meta: { type?: string } }

/** Reusable taxonomy screen: add form on the left, searchable list with quick edit + bulk delete on the right. */
export async function TermsManager({ tax, base, title, user, sp, hierarchical, withImage, count, linkToTerms, extra }: {
  tax: string; base: string; title: string; user: SessionUser; sp: SP; hierarchical?: boolean; withImage?: boolean;
  /** SQL fragment for usage count, using alias t */ count?: string; linkToTerms?: (t: T) => string; extra?: "type";
}) {
  const lp = listParams(sp, { sorts: ["name", "slug", "count"], sort: "name", dir: "asc", user, screen: tax });
  const db = await getDb();
  const where = ["t.taxonomy = $1"]; const params: unknown[] = [tax];
  if (lp.q) { params.push(likeOf(lp.q)); where.push(`(t.name ilike $2 or t.slug ilike $2)`); }
  const cnt = count ?? "(select count(*) from object_terms o where o.term_id = t.id)";
  const order = { name: "t.name", slug: "t.slug", count: "count" }[lp.sort];
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from terms t where ${where.join(" and ")}`, params)).rows[0].n;
  const rows = (await db.query<T>(`select t.id, t.name, t.slug, t.description, t.parent_id, t.image_id, t.meta, ${cnt}::int as count from terms t where ${where.join(" and ")} order by ${order} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, params)).rows;
  const parents = hierarchical ? (await db.query<{ id: number; name: string }>("select id, name from terms where taxonomy = $1 order by name", [tax])).rows : [];
  const nameOf = new Map(parents.map((p) => [p.id, p.name]));
  const back = base;
  return (
    <div>
      <PageHead title={title} />
      <Notice sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card title="Add new">
          <form action={saveTerm} className="space-y-3">
            <input type="hidden" name="tax" value={tax} /><input type="hidden" name="back" value={back} />
            <Field label="Name"><input name="name" required className={input} /></Field>
            <Field label="Slug" hint="The URL-friendly version of the name."><input name="slug" className={input} /></Field>
            {hierarchical && <Field label="Parent"><select name="parent_id" className={input}><option value="">None</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
            {extra === "type" && <Field label="Type"><select name="type" className={input}><option value="select">Select</option><option value="button">Button</option><option value="color">Colour</option></select></Field>}
            <Field label="Description"><textarea name="description" rows={3} className={textarea} /></Field>
            {withImage && <MediaPick name="image_id" value={null} label="Image" />}
            <button className={btn}>Add</button>
          </form>
        </Card>
        <DataTable<T>
          base={base} lp={lp} rows={rows} total={total} rowId={(r) => r.id} screen={tax} hidden={screenPrefs(user, tax).hidden} searchPlaceholder={`Search ${title.toLowerCase()}`}
          bulk={{ action: bulkTerms, ops: [{ value: "delete", label: "Delete" }] }}
          formFields={{ tax }}
          cols={[
            { key: "name", label: "Name", sort: "name", fixed: true, render: (r) => (
              <div>
                {linkToTerms ? <Link href={linkToTerms(r)} className="font-semibold text-navy-900 hover:underline">{r.name}</Link> : <span className="font-semibold text-navy-900">{hierarchical && r.parent_id ? "— " : ""}{r.name}</span>}
                <RowActions>
                  <QuickEdit>
                    <form action={saveTerm} className="space-y-2">
                      <input type="hidden" name="tax" value={tax} /><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={r.id} />
                      <input name="name" defaultValue={r.name} className={input} aria-label="Name" /><input name="slug" defaultValue={r.slug} className={input} aria-label="Slug" />
                      {hierarchical && <select name="parent_id" defaultValue={r.parent_id ?? ""} className={input}><option value="">No parent</option>{parents.filter((p) => p.id !== r.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
                      <textarea name="description" rows={2} defaultValue={r.description} className={textarea} aria-label="Description" />
                      <button className={btn}>Update</button>
                    </form>
                  </QuickEdit>
                  {linkToTerms && <Link href={linkToTerms(r)}>Configure terms</Link>}
                </RowActions>
              </div>
            ) },
            { key: "desc", label: "Description", render: (r) => <span className="text-ink-600">{r.description || "–"}</span> },
            ...(hierarchical ? [{ key: "parent", label: "Parent", render: (r: T) => nameOf.get(r.parent_id ?? -1) ?? "–" }] : []),
            { key: "slug", label: "Slug", sort: "slug", render: (r) => r.slug },
            { key: "count", label: "Count", sort: "count", render: (r) => r.count },
          ]}
        />
      </div>
    </div>
  );
}
