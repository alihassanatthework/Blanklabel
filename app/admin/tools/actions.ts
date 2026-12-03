"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { createApiKey } from "@/lib/server/apikeys";
import { createBackup } from "@/lib/server/backup";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { HANDLERS, enqueue, runDueJobs, runJob } from "@/lib/server/jobs";
import { flash, idsFrom, numIds, str } from "@/lib/server/kit";
import { randomBytes } from "node:crypto";
import { redeliver } from "@/lib/server/webhooks";

/* ---- scheduled actions ---- */
export async function jobAction(fd: FormData) {
  const user = await requireStaff("tools");
  const act = str(fd, "act"), id = Number(str(fd, "id")), B = "/admin/tools/scheduled";
  const db = await getDb();
  if (act === "run_due") { const n = await runDueJobs(); flash(B, `${n} due action(s) processed.`); }
  if (act === "enqueue") {
    const name = str(fd, "name", 40);
    if (!HANDLERS[name]) flash(B, "Unknown action.", "error");
    const at = str(fd, "at");
    const jid = await enqueue(name, {}, at ? new Date(at) : new Date());
    if (!at) await runJob(jid);
    flash(B, at ? "Scheduled." : "Action ran.");
  }
  if (act === "run") await runJob(id);
  if (act === "cancel") await db.query("update jobs set status = 'cancelled', finished_at = now() where id = $1 and status = 'pending'", [id]);
  if (act === "retry") await db.query("update jobs set status = 'pending', run_at = now(), attempts = 0 where id = $1 and status in ('failed','cancelled')", [id]);
  if (act === "clear") await db.query("delete from jobs where status in ('completed','cancelled')");
  await audit(user.id, `job.${act}`, "job", String(id || ""));
  flash(B, "Done.");
}

/* ---- maintenance ---- */
export async function maintenanceAction(fd: FormData) {
  const user = await requireStaff("tools");
  const act = str(fd, "act"), B = "/admin/tools/maintenance", db = await getDb();
  let msg = "Done.";
  if (act === "cache") { revalidateTag("catalog"); revalidateTag("settings"); revalidatePath("/", "layout"); msg = "Caches purged."; }
  if (act === "sessions") msg = `${(await db.query("delete from sessions where expires_at < now()")).rowCount} expired session(s) removed.`;
  if (act === "logs") msg = `${(await db.query("delete from app_logs where at < now() - interval '30 days'")).rowCount} old log line(s) removed.`;
  if (act === "tokens") msg = `${(await db.query("delete from user_tokens where expires_at < now()")).rowCount} expired token(s) removed.`;
  if (act === "emails") msg = `${(await db.query("delete from email_outbox where created_at < now() - interval '60 days'")).rowCount} old email record(s) removed.`;
  if (act === "revisions") msg = `${(await db.query("delete from revisions where id in (select id from revisions r where (select count(*) from revisions x where x.post_id = r.post_id and x.created_at > r.created_at) >= 10)")).rowCount} old revision(s) removed.`;
  await audit(user.id, `maintenance.${act}`, "system", null);
  flash(B, msg);
}
export async function setMaintenanceMode(fd: FormData) {
  const user = await requireStaff("settings");
  const db = await getDb();
  const cur = (await db.query<{ value: Record<string, unknown> }>("select value from settings where key = 'advanced'")).rows[0]?.value ?? {};
  await db.query("insert into settings(key, value) values('advanced', $1::jsonb) on conflict (key) do update set value = excluded.value", [JSON.stringify({ ...cur, maintenance: fd.get("on") === "on", maintenanceMessage: str(fd, "message", 300) || "We'll be back shortly." })]);
  await audit(user.id, "maintenance.mode", "system", null);
  revalidateTag("settings");
  flash("/admin/tools/maintenance", "Maintenance mode updated.");
}

/* ---- backups ---- */
export async function backupAction(fd: FormData) {
  const user = await requireStaff("security");
  const act = str(fd, "act"), B = "/admin/backups";
  if (act === "create") { const id = await createBackup("manual"); await audit(user.id, "backup.create", "backup", String(id)); flash(B, `Backup #${id} created.`); }
  if (act === "delete") { await (await getDb()).query("delete from backups where id = $1", [Number(str(fd, "id"))]); flash(B, "Backup deleted."); }
  flash(B, "Done.");
}

/* ---- API keys ---- */
export async function createKey(fd: FormData) {
  const user = await requireStaff("security");
  const desc = str(fd, "description", 120), perm = str(fd, "permission");
  if (!desc) flash("/admin/tools/api-keys", "Describe what this key is for.", "error");
  const key = await createApiKey(user.id, desc, perm === "write" ? "write" : perm === "read_write" ? "read_write" : "read");
  await audit(user.id, "apikey.create", "apikey", null, undefined, { desc });
  flash(`/admin/tools/api-keys?key=${encodeURIComponent(key)}`, "Key created. Copy it now: it is shown only once.", "warn");
}
export async function revokeKey(fd: FormData) {
  const user = await requireStaff("security");
  await (await getDb()).query("update api_keys set revoked = true where id = $1", [Number(str(fd, "id"))]);
  await audit(user.id, "apikey.revoke", "apikey", str(fd, "id"));
  flash("/admin/tools/api-keys", "Key revoked.");
}

/* ---- webhooks ---- */
export async function saveWebhook(fd: FormData) {
  const user = await requireStaff("security");
  const url = str(fd, "url", 500), name = str(fd, "name", 80), B = "/admin/tools/webhooks";
  if (!/^https:\/\/[^\s]+$/.test(url) && !/^http:\/\/localhost[:/]/.test(url)) flash(B, "The delivery URL must start with https://", "error");
  if (!name) flash(B, "Give the webhook a name.", "error");
  const id = Number(str(fd, "id")) || null;
  const secret = str(fd, "secret", 100) || randomBytes(18).toString("base64url");
  const db = await getDb();
  if (id) await db.query("update webhooks set name=$2, topic=$3, url=$4, status=$5 where id=$1", [id, name, str(fd, "topic", 30) || "*", url, str(fd, "status") === "paused" ? "paused" : "active"]);
  else await db.query("insert into webhooks(name, topic, url, secret) values($1,$2,$3,$4)", [name, str(fd, "topic", 30) || "*", url, secret]);
  await audit(user.id, "webhook.save", "webhook", String(id ?? ""));
  flash(B, "Webhook saved.");
}
export async function webhookAction(fd: FormData) {
  await requireStaff("security");
  const act = str(fd, "act"), id = Number(str(fd, "id")), B = "/admin/tools/webhooks";
  const db = await getDb();
  if (act === "delete") await db.query("delete from webhooks where id = $1", [id]);
  if (act === "redeliver") { const ok = await redeliver(id); flash(B, ok ? "Delivered." : "Delivery failed again: see the log.", ok ? "ok" : "warn"); }
  if (act === "test") {
    const { dispatch } = await import("@/lib/server/webhooks");
    await dispatch("*", { test: true });
    flash(B, "Test event sent to subscribed webhooks.");
  }
  flash(B, "Done.");
}

/* ---- privacy requests ---- */
export async function privacyRequest(fd: FormData) {
  const user = await requireStaff("tools");
  const email = str(fd, "email", 200).toLowerCase(), kind = str(fd, "kind") === "erase" ? "erase" : "export", B = "/admin/tools/privacy";
  if (!/^\S+@\S+\.\S+$/.test(email)) flash(B, "Enter a valid email address.", "error");
  await (await getDb()).query("insert into privacy_requests(kind, email) values($1,$2)", [kind, email]);
  await audit(user.id, "privacy.request", "privacy", email, undefined, { kind });
  flash(B, "Request logged.");
}
/** Erase: anonymise order PII (orders are financial records) and delete messages, comments, subscriptions and form entries for the email. */
export async function runPrivacy(fd: FormData) {
  const user = await requireStaff("tools");
  const id = Number(str(fd, "id")), B = "/admin/tools/privacy";
  const db = await getDb();
  const r = (await db.query<{ kind: string; email: string; status: string }>("select kind, email, status from privacy_requests where id = $1", [id])).rows[0];
  if (!r) flash(B, "Request not found.", "error");
  if (r!.kind === "erase") {
    if (str(fd, "confirm") !== "ERASE") flash(B, 'Type ERASE to confirm. This cannot be undone.', "error");
    const e = r!.email;
    await db.query(`update orders set email='erased@invalid', customer = jsonb_build_object('firstName','Erased','lastName','','company','','phone','','email','erased@invalid'), shipping_address = jsonb_build_object('name','Erased','line1','','city',shipping_address->>'city','state',shipping_address->>'state','zip',''), billing='{}' where lower(email) = $1`, [e]);
    await db.query("delete from contact_messages where lower(email) = $1", [e]);
    await db.query("delete from comments where lower(email) = $1", [e]);
    await db.query("delete from subscribers where lower(email) = $1", [e]);
    await db.query("delete from reviews where lower(email) = $1", [e]).catch(() => {});
    await db.query("delete from form_submissions where data::text ilike $1", [`%${e}%`]);
  }
  await db.query("update privacy_requests set status = 'completed', completed_at = now() where id = $1", [id]);
  await audit(user.id, `privacy.${r!.kind}`, "privacy", r!.email);
  flash(B, r!.kind === "erase" ? "Personal data erased." : "Marked complete. Download the export from the list.");
}
export async function bulkLogs(fd: FormData) {
  await requireStaff("tools");
  void idsFrom; void numIds;
  const level = str(fd, "level", 10);
  await (await getDb()).query(level ? "delete from app_logs where level = $1" : "delete from app_logs", level ? [level] : []);
  flash("/admin/tools/logs", "Logs cleared.");
}
