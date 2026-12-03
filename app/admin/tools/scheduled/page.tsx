import { Card, DataTable, Field, Notice, PageHead, StatusBadge, btn, btnGhost, input } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { HANDLERS } from "@/lib/server/jobs";
import { listParams, type SP } from "@/lib/server/kit";
import { jobAction } from "../actions";

interface Row { id: number; name: string; status: string; run_at: Date; attempts: number; last_error: string | null; result: unknown; finished_at: Date | null }
const Btn = ({ id, act, label }: { id: number; act: string; label: string }) => <form action={jobAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="act" value={act} /><button type="submit">{label}</button></form>;
export default async function Scheduled({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("tools");
  const sp = await searchParams;
  const lp = listParams(sp, { user, screen: "jobs", perPage: 25 });
  const db = await getDb();
  const cnt = Object.fromEntries((await db.query<{ status: string; n: number }>("select status, count(*)::int n from jobs group by 1")).rows.map((r) => [r.status, r.n]));
  const p: unknown[] = lp.status === "all" ? [] : [lp.status];
  const w = lp.status === "all" ? "true" : "status = $1";
  const n = (await db.query<{ n: number }>(`select count(*)::int n from jobs where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select id, name, status, run_at, attempts, last_error, result, finished_at from jobs where ${w} order by run_at desc, id desc limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  return (
    <div>
      <PageHead title="Scheduled actions"><form action={jobAction}><input type="hidden" name="act" value="run_due" /><button className={btn}>Run due actions now</button></form><form action={jobAction}><input type="hidden" name="act" value="clear" /><button className={btnGhost}>Clear finished</button></form></PageHead>
      <Notice sp={sp} />
      <p className="mb-3 text-sm text-ink-600">Recurring maintenance (scheduled publishing, trash, retention, backups, webhook retries) is queued automatically and processed by the cron endpoint; failed actions retry up to 3 times.</p>
      <DataTable<Row> base="/admin/tools/scheduled" lp={lp} rows={rows} total={n} rowId={(r) => r.id}
        tabs={[{ key: "all", label: "All" }, ...["pending", "running", "completed", "failed", "cancelled"].map((s) => ({ key: s, label: s[0].toUpperCase() + s.slice(1), count: cnt[s] ?? 0 }))]}
        cols={[{ key: "name", label: "Action", fixed: true, render: (r) => <div><b>{HANDLERS[r.name]?.label ?? r.name}</b>{r.last_error && <p className="text-xs text-danger">{r.last_error}</p>}{r.result ? <p className="font-mono text-xs text-ink-600">{JSON.stringify(r.result)}</p> : null}
          <div className="mt-1 flex gap-3 text-xs text-navy-700 [&_button]:underline">{["pending", "failed"].includes(r.status) && <Btn id={r.id} act="run" label="Run now" />}{r.status === "pending" && <Btn id={r.id} act="cancel" label="Cancel" />}{["failed", "cancelled"].includes(r.status) && <Btn id={r.id} act="retry" label="Retry" />}</div></div> },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> }, { key: "run", label: "Scheduled", render: (r) => when(r.run_at) }, { key: "att", label: "Attempts", render: (r) => r.attempts }]} />
      <Card title="Schedule an action" className="mt-5"><form action={jobAction} className="flex flex-wrap items-end gap-3"><input type="hidden" name="act" value="enqueue" />
        <Field label="Action"><select name="name" className={input}>{Object.entries(HANDLERS).map(([k, h]) => <option key={k} value={k}>{h.label}</option>)}</select></Field>
        <Field label="Run at (blank = now)"><input type="datetime-local" name="at" className={input} /></Field><button className={btn}>Schedule</button></form></Card>
    </div>
  );
}
