import Link from "next/link";
import { Card, Notice, PageHead, btnGhost } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { deleteForm } from "./actions";

export default async function Forms({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("forms");
  const sp = await searchParams;
  const { rows } = await (await getDb()).query<{ id: number; name: string; slug: string; active: boolean; created_at: Date; n: number; fresh: number }>(
    "select f.id, f.name, f.slug, f.active, f.created_at, (select count(*) from form_submissions s where s.form_id = f.id and s.status <> 'trash')::int n, (select count(*) from form_submissions s where s.form_id = f.id and s.status = 'new')::int fresh from forms f order by f.name");
  return (
    <div>
      <PageHead title="Forms" add={{ href: "/admin/forms/new" }} />
      <Notice sp={sp} />
      <Card><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Form</th><th>Endpoint</th><th>Entries</th><th>Status</th><th>Created</th><th /></tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={6} className="py-6 text-ink-600">No forms yet. Quote and sample requests from the site appear here automatically.</td></tr>}
          {rows.map((f) => <tr key={f.id} className="border-b border-line"><td className="py-2"><Link className="font-semibold text-navy-900 hover:underline" href={`/admin/forms/${f.id}`}>{f.name}</Link></td><td className="font-mono text-xs">POST /api/forms/submit/{f.slug}</td>
            <td><Link className="text-navy-700 hover:underline" href={`/admin/forms/submissions?form=${f.id}`}>{f.n}</Link>{f.fresh > 0 && <span className="ml-1 rounded-full bg-navy-700 px-1.5 text-xs text-white">{f.fresh} new</span>}</td><td>{f.active ? "Active" : "Disabled"}</td><td>{when(f.created_at)}</td>
            <td>{!["quote", "sample"].includes(f.slug) && <form action={deleteForm}><input type="hidden" name="id" value={f.id} /><button className={btnGhost}>Delete</button></form>}</td></tr>)}</tbody></table></Card>
    </div>
  );
}
