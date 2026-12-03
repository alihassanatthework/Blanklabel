import { Card, Notice, PageHead, btn, btnGhost, input } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { clear404, create404Redirect } from "../actions";

export default async function NotFoundLog({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("content");
  const sp = await searchParams;
  const { rows } = await (await getDb()).query<{ path: string; hits: number; referrer: string | null; last_at: Date }>("select * from not_found_log order by hits desc, last_at desc limit 200");
  return (
    <div>
      <PageHead title="404 log"><form action={clear404}><button className={btnGhost}>Clear all</button></form></PageHead>
      <Notice sp={sp} />
      <Card><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Missing URL</th><th>Hits</th><th>Last seen</th><th>Referrer</th><th>Redirect to</th></tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={5} className="py-6 text-ink-600">No 404s recorded.</td></tr>}
          {rows.map((r) => <tr key={r.path} className="border-b border-line align-top"><td className="py-2 font-mono text-xs">{r.path}</td><td>{r.hits}</td><td>{when(r.last_at)}</td><td className="max-w-48 truncate text-xs">{r.referrer ?? "-"}</td>
            <td><form action={create404Redirect} className="flex gap-1"><input type="hidden" name="path" value={r.path} /><input name="to" className={input} placeholder="/new-url" aria-label="Destination" /><button className={btn}>Create</button></form></td></tr>)}</tbody></table></Card>
    </div>
  );
}
