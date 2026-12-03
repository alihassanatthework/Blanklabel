import { Card, Field, Notice, PageHead, btn, btnGhost, textarea } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { cfg } from "@/lib/server/config";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { EXTRA_DEFAULTS } from "@/lib/admin/settings-schema";
import { maintenanceAction, setMaintenanceMode } from "../actions";

const ACTIONS: [string, string, string][] = [["cache", "Purge caches", "Refresh the catalogue, settings and page caches immediately."], ["sessions", "Remove expired sessions", "Signed-out and expired login sessions."], ["tokens", "Remove expired tokens", "Password-reset and verification tokens."], ["logs", "Trim logs older than 30 days", "Application log lines."], ["emails", "Trim email records older than 60 days", "Outbox history."], ["revisions", "Trim old revisions", "Keep the 10 newest revisions per post."]];
export default async function Maintenance({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("tools");
  const sp = await searchParams;
  const adv = await cfg("advanced", EXTRA_DEFAULTS.advanced as { maintenance: boolean; maintenanceMessage: string });
  const db = await getDb();
  const sizes = (await db.query<{ t: string; n: number }>("select 'orders' t, count(*)::int n from orders union all select 'products', count(*)::int from products union all select 'media', count(*)::int from media union all select 'posts', count(*)::int from posts union all select 'sessions', count(*)::int from sessions union all select 'logs', count(*)::int from app_logs")).rows;
  return (
    <div><PageHead title="Maintenance" /><Notice sp={sp} />
      <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
        <Card title="Maintenance mode"><form action={setMaintenanceMode} className="space-y-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="on" defaultChecked={adv.maintenance} /> Show a maintenance page to visitors (staff can still sign in)</label><Field label="Message"><textarea name="message" rows={2} defaultValue={adv.maintenanceMessage} className={textarea} /></Field><button className={btn}>Save</button></form></Card>
        <Card title="Database"><ul className="grid grid-cols-2 gap-1 text-sm">{sizes.map((s) => <li key={s.t}>{s.t}: <b>{s.n}</b></li>)}</ul></Card>
        {ACTIONS.map(([a, t, d]) => <Card key={a} title={t}><p className="mb-3 text-sm text-ink-600">{d}</p><form action={maintenanceAction}><input type="hidden" name="act" value={a} /><button className={btnGhost}>Run</button></form></Card>)}
      </div>
    </div>
  );
}
