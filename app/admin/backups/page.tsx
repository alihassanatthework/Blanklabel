import { Card, Notice, PageHead, btn, btnGhost } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { backupAction } from "../tools/actions";

export default async function Backups({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("security");
  const sp = await searchParams;
  const rows = (await (await getDb()).query<{ id: number; kind: string; size: number; tables: Record<string, number>; created_at: Date }>("select id, kind, size, tables, created_at from backups order by created_at desc")).rows;
  return (
    <div><PageHead title="Backups"><form action={backupAction}><input type="hidden" name="act" value="create" /><button className={btn}>Create backup now</button></form></PageHead><Notice sp={sp} />
      <p className="mb-4 max-w-3xl text-sm text-ink-600">A backup is a compressed JSON snapshot of store and content data (products, orders, posts, comments, settings, subscribers…). Passwords and 2FA secrets are never included, and media files are not (they live in the database: use your host&apos;s Postgres backups for a full restore). The last 10 are kept; a weekly backup is queued automatically.</p>
      <Card><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">#</th><th>Created</th><th>Type</th><th>Size</th><th>Rows</th><th /></tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={6} className="py-4 text-ink-600">No backups yet.</td></tr>}{rows.map((b) => <tr key={b.id} className="border-b border-line"><td className="py-2">{b.id}</td><td>{when(b.created_at)}</td><td>{b.kind}</td><td>{(b.size / 1024).toFixed(0)} KB</td><td className="text-xs text-ink-600">{Object.values(b.tables).filter((n) => n > 0).reduce((a, n) => a + n, 0)}</td>
          <td className="flex gap-2"><a className={`${btnGhost} inline-flex items-center`} href={`/admin/backups/download?id=${b.id}`}>Download</a><form action={backupAction}><input type="hidden" name="act" value="delete" /><input type="hidden" name="id" value={b.id} /><button className={btnGhost}>Delete</button></form></td></tr>)}</tbody></table></Card>
    </div>
  );
}
