import Link from "next/link";
import { Notice, PageHead, StatusTabs, btnGhost, field } from "@/components/admin/kit";
import { Confirm } from "@/components/admin/Confirm";
import { when } from "@/components/admin/ui";
import { can, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { one, type SP } from "@/lib/server/kit";
import { TRASH_SOURCES } from "@/lib/server/trash";
import { emptyTrash, trashBulk } from "./actions";

export default async function TrashPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("dashboard");
  const sp = await searchParams;
  const only = one(sp.status) || "all";
  const db = await getDb();
  const sources = [];
  for (const s of TRASH_SOURCES) if (await can(user, s.cap)) sources.push(s);
  const counts: Record<string, number> = {};
  const items: { type: string; label: string; id: string; title: string; at: Date; href?: string }[] = [];
  for (const s of sources) {
    counts[s.key] = (await db.query<{ n: number }>(`select count(*)::int as n from ${s.table} where ${s.where}`)).rows[0].n;
    if (only !== "all" && only !== s.key) continue;
    const { rows } = await db.query<{ id: string; title: string; at: Date }>(`select ${s.id} as id, ${s.title} as title, ${s.at} as at from ${s.table} where ${s.where} order by at desc limit 100`);
    for (const r of rows) items.push({ type: s.key, label: s.label, id: r.id, title: r.title || "(untitled)", at: r.at, href: s.href?.(r.id) });
  }
  items.sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div>
      <PageHead title="Trash" />
      <Notice sp={sp} />
      <p className="mb-3 text-sm text-ink-600">Items in the Trash are deleted permanently after 30 days (orders are never deleted automatically).</p>
      <StatusTabs base="/admin/trash" active={only} tabs={[{ key: "all", label: "All", count: total }, ...sources.filter((s) => counts[s.key]).map((s) => ({ key: s.key, label: s.label + "s", count: counts[s.key] }))]} />
      <form action={trashBulk}>
        <div className="mb-2 flex items-center gap-2">
          <select name="op" className={field} defaultValue="restore" aria-label="Bulk action"><option value="restore">Restore</option><option value="delete">Delete permanently</option></select>
          <button className={btnGhost}>Apply</button>
        </div>
        <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy-50"><tr><th className="w-8 px-3 py-2" /><th className="px-3 py-2">Item</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Trashed</th></tr></thead>
            <tbody className="divide-y divide-line [&_td]:px-3 [&_td]:py-2">
              {items.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-ink-600">The Trash is empty.</td></tr>}
              {items.map((i) => (
                <tr key={`${i.type}:${i.id}`}>
                  <td><input type="checkbox" name="ids" value={`${i.type}:${i.id}`} aria-label="Select" /></td>
                  <td>{i.href ? <Link href={i.href} className="font-semibold text-navy-900 hover:underline">{i.title}</Link> : i.title}</td>
                  <td>{i.label}</td><td>{when(i.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>
      {total > 0 && (
        <form action={emptyTrash} className="mt-4"><input type="hidden" name="type" value={only === "all" ? "" : only} /><Confirm message="Permanently delete everything in the Trash?" className="text-sm font-semibold text-danger hover:underline">Empty Trash</Confirm></form>
      )}
    </div>
  );
}
