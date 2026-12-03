import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { cfg } from "./config";
import { getDb } from "./db";
import { runPostSchedule } from "./posts";
import { runProductSchedule } from "./products";
import { purgeTrash } from "./trash";
import { createBackup } from "./backup";
import { retryDeliveries } from "./webhooks";

export const HANDLERS: Record<string, { label: string; every?: number; run: (payload: Record<string, unknown>) => Promise<Record<string, unknown>> }> = {
  publish_scheduled: { label: "Publish scheduled products & posts", every: 5 * 60, run: async () => ({ products: await runProductSchedule(), posts: await runPostSchedule() }) },
  purge_trash: { label: "Empty trash older than 30 days", every: 86400, run: async () => ({ purged: await purgeTrash(30) }) },
  retention: { label: "Apply data-retention rules", every: 86400, run: async () => applyRetention() },
  purge_cache: { label: "Purge page and catalogue caches", run: async () => { revalidateTag("catalog"); revalidateTag("settings"); revalidatePath("/", "layout"); return { ok: true }; } },
  backup: { label: "Create a data backup", every: 86400 * 7, run: async () => ({ id: await createBackup("scheduled") }) },
  webhook_retry: { label: "Retry failed webhook deliveries", every: 15 * 60, run: async () => ({ retried: await retryDeliveries() }) },
  cleanup_sessions: { label: "Remove expired sessions & tokens", every: 86400, run: async () => {
    const db = await getDb();
    const a = await db.query("delete from sessions where expires_at < now()"); await db.query("delete from rate_limits where reset_at < now()");
    const b = await db.query("delete from user_tokens where expires_at < now() - interval '7 days'");
    return { sessions: a.rowCount, tokens: b.rowCount };
  } },
};

async function applyRetention() {
  const a = await cfg("accounts", { retainPendingDays: 7, retainFailedDays: 30, retainCancelledDays: 60, retainLogsDays: 90, erasePersonalDays: 0 });
  const db = await getDb();
  const del = async (status: string, days: number) => (days > 0 ? (await db.query("delete from orders where status = $1 and payment_status <> 'paid' and created_at < now() - ($2 || ' days')::interval", [status, String(days)])).rowCount : 0);
  const out = { pending: await del("pending_payment", a.retainPendingDays), failed: await del("failed", a.retainFailedDays), cancelled: await del("cancelled", a.retainCancelledDays), logs: 0, anonymised: 0 };
  if (a.retainLogsDays > 0) out.logs = (await db.query("delete from app_logs where at < now() - ($1 || ' days')::interval", [String(a.retainLogsDays)])).rowCount;
  if (a.erasePersonalDays > 0) out.anonymised = (await db.query(`update orders set email = 'erased@invalid', customer = jsonb_build_object('firstName','Erased','lastName','','company','','phone','','email','erased@invalid'), shipping_address = jsonb_build_object('name','Erased','line1','','city',shipping_address->>'city','state',shipping_address->>'state','zip','')
    where status in ('delivered','shipped') and email <> 'erased@invalid' and created_at < now() - ($1 || ' days')::interval`, [String(a.erasePersonalDays)])).rowCount;
  return out;
}

export async function enqueue(name: string, payload: Record<string, unknown> = {}, runAt = new Date()) {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>("insert into jobs(name, payload, run_at) values($1,$2::jsonb,$3) returning id", [name, JSON.stringify(payload), runAt]);
  return rows[0].id;
}

export async function runJob(id: number): Promise<void> {
  const db = await getDb();
  const j = (await db.query<{ id: number; name: string; payload: Record<string, unknown>; attempts: number }>("update jobs set status = 'running', attempts = attempts + 1 where id = $1 and status in ('pending','failed') returning id, name, payload, attempts", [id])).rows[0];
  if (!j) return;
  const h = HANDLERS[j.name];
  try {
    if (!h) throw new Error(`Unknown job "${j.name}"`);
    const result = await h.run(j.payload);
    await db.query("update jobs set status = 'completed', result = $2::jsonb, finished_at = now(), last_error = null where id = $1", [id, JSON.stringify(result)]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Retry with backoff up to 3 attempts, then leave it failed for a manual retry.
    if (j.attempts < 3) await db.query("update jobs set status = 'pending', last_error = $2, run_at = now() + ($3 || ' minutes')::interval where id = $1", [id, msg.slice(0, 500), String(j.attempts * 5)]);
    else await db.query("update jobs set status = 'failed', last_error = $2, finished_at = now() where id = $1", [id, msg.slice(0, 500)]);
  }
}

/** Run due jobs and keep the recurring ones scheduled. Called by the cron endpoint and the Scheduled actions screen. */
export async function runDueJobs(limit = 20): Promise<number> {
  const db = await getDb();
  for (const [name, h] of Object.entries(HANDLERS)) {
    if (!h.every) continue;
    const has = await db.query("select 1 from jobs where name = $1 and (status = 'pending' or (status = 'completed' and finished_at > now() - ($2 || ' seconds')::interval)) limit 1", [name, String(h.every)]);
    if (!has.rows[0]) await enqueue(name);
  }
  const due = (await db.query<{ id: number }>("select id from jobs where status = 'pending' and run_at <= now() order by run_at limit $1", [limit])).rows;
  for (const j of due) await runJob(j.id);
  return due.length;
}
