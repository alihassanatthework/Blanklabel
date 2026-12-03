import { Card, Field, Notice, PageHead, StatusBadge, btn, btnGhost, input } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { TOPICS } from "@/lib/server/webhooks";
import { saveWebhook, webhookAction } from "../actions";

export default async function Webhooks({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("security");
  const sp = await searchParams;
  const db = await getDb();
  const hooks = (await db.query<{ id: number; name: string; topic: string; url: string; status: string; secret: string }>("select * from webhooks order by id desc")).rows;
  const log = (await db.query<{ id: number; name: string; topic: string; status_code: number | null; response: string | null; ok: boolean; attempts: number; created_at: Date }>("select d.id, w.name, d.topic, d.status_code, d.response, d.ok, d.attempts, d.created_at from webhook_deliveries d join webhooks w on w.id = d.webhook_id order by d.id desc limit 30")).rows;
  return (
    <div><PageHead title="Webhooks"><form action={webhookAction}><input type="hidden" name="act" value="test" /><button className={btnGhost}>Send test event</button></form></PageHead><Notice sp={sp} />
      <p className="mb-4 max-w-3xl text-sm text-ink-600">Each delivery is a JSON POST with <code>X-BL-Topic</code> and an <code>X-BL-Signature</code> header: base64(HMAC-SHA256(body, secret)). Failed deliveries are retried automatically.</p>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card title="Webhooks">{hooks.length === 0 && <p className="text-sm text-ink-600">No webhooks yet.</p>}<ul className="divide-y divide-line text-sm">{hooks.map((h) => <li key={h.id} className="py-3"><div className="flex flex-wrap items-center gap-2"><b>{h.name}</b><StatusBadge status={h.status} /><span className="text-ink-600">{h.topic}</span></div><p className="break-all font-mono text-xs">{h.url}</p><p className="mt-1 text-xs text-ink-600">Secret: <code>{h.secret}</code></p>
            <form action={webhookAction} className="mt-1"><input type="hidden" name="id" value={h.id} /><input type="hidden" name="act" value="delete" /><button className="text-xs text-navy-700 underline">Delete</button></form></li>)}</ul></Card>
          <Card title="Recent deliveries"><table className="w-full text-left text-xs"><thead><tr className="border-b text-ink-600"><th className="py-1">When</th><th>Hook</th><th>Topic</th><th>Result</th><th /></tr></thead><tbody>{log.map((d) => <tr key={d.id} className="border-b border-line"><td className="py-1.5">{when(d.created_at)}</td><td>{d.name}</td><td>{d.topic}</td><td className={d.ok ? "text-teal-700" : "text-danger"}>{d.status_code ?? "error"} {d.ok ? "OK" : (d.response ?? "").slice(0, 40)} ×{d.attempts}</td><td>{!d.ok && <form action={webhookAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="act" value="redeliver" /><button className="underline">Retry</button></form>}</td></tr>)}</tbody></table></Card>
        </div>
        <Card title="Add webhook"><form action={saveWebhook} className="space-y-3"><Field label="Name"><input name="name" className={input} /></Field><Field label="Topic"><select name="topic" className={input}>{TOPICS.map((t) => <option key={t} value={t}>{t === "*" ? "All events" : t}</option>)}</select></Field><Field label="Delivery URL"><input name="url" className={input} placeholder="https://" /></Field><Field label="Secret (blank = generate)"><input name="secret" className={input} /></Field><button className={btn}>Save webhook</button></form></Card>
      </div>
    </div>
  );
}
