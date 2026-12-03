import { Card, Field, Notice, PageHead, StatusBadge, btn, btnGhost, input } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { privacyRequest, runPrivacy } from "../actions";

export default async function Privacy({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("tools");
  const sp = await searchParams;
  const rows = (await (await getDb()).query<{ id: number; kind: string; email: string; status: string; created_at: Date; completed_at: Date | null }>("select id, kind, email, status, created_at, completed_at from privacy_requests order by id desc limit 100")).rows;
  return (
    <div><PageHead title="Privacy requests" /><Notice sp={sp} />
      <p className="mb-4 max-w-3xl text-sm text-ink-600">Data-subject requests by email. <b>Export</b> bundles orders, messages, comments, subscriptions and form entries as JSON. <b>Erase</b> anonymises orders (totals are kept for accounting) and deletes messages, comments, subscriptions and form entries.</p>
      <Card title="Log a request"><form action={privacyRequest} className="flex flex-wrap items-end gap-3"><Field label="Customer email"><input name="email" type="email" className={input} /></Field><Field label="Request"><select name="kind" className={input}><option value="export">Export personal data</option><option value="erase">Erase personal data</option></select></Field><button className={btn}>Log request</button></form></Card>
      <Card title="Requests" className="mt-5"><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Email</th><th>Type</th><th>Status</th><th>Logged</th><th /></tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={5} className="py-4 text-ink-600">No requests.</td></tr>}{rows.map((r) => <tr key={r.id} className="border-b border-line"><td className="py-2">{r.email}</td><td>{r.kind}</td><td><StatusBadge status={r.status} /></td><td>{when(r.created_at)}</td>
          <td className="space-x-2">{r.kind === "export" && <a className="text-navy-700 underline" href={`/admin/tools/privacy/export?id=${r.id}`}>Download</a>}{r.status !== "completed" && <form action={runPrivacy} className="inline-flex items-center gap-1"><input type="hidden" name="id" value={r.id} />{r.kind === "erase" && <input name="confirm" placeholder="Type ERASE" className={`${input} w-28`} />}<button className={btnGhost}>{r.kind === "erase" ? "Erase" : "Mark complete"}</button></form>}</td></tr>)}</tbody></table></Card>
    </div>
  );
}
