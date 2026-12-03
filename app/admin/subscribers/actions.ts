"use server";

import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { sendEmail } from "@/lib/server/email";
import { audit } from "@/lib/server/http";
import { flash, idsFrom, numIds, str } from "@/lib/server/kit";

const BACK = "/admin/subscribers";
export async function bulkSubscribers(fd: FormData) {
  const user = await requireStaff("promos");
  const op = str(fd, "op"), ids = numIds(fd);
  if (!ids.length) flash(BACK, "Select at least one subscriber.", "warn");
  const db = await getDb();
  const sql: Record<string, string> = { unsub: "update subscribers set status = 'unsubscribed' where id = any($1::bigint[])", resub: "update subscribers set status = 'subscribed' where id = any($1::bigint[])", delete: "delete from subscribers where id = any($1::bigint[])" };
  if (!sql[op]) flash(BACK, "Choose an action.", "warn");
  const r = await db.query(sql[op], [ids]);
  await audit(user.id, `subscribers.${op}`, "subscriber", ids.join(","));
  flash(BACK, `${r.rowCount} subscriber(s) updated.`);
}
export async function addSubscribers(fd: FormData) {
  await requireStaff("promos");
  const emails = str(fd, "emails", 50000).split(/[\s,;]+/).map((e) => e.toLowerCase()).filter((e) => /^\S+@\S+\.\S+$/.test(e));
  const db = await getDb();
  let n = 0;
  for (const e of new Set(emails)) n += (await db.query("insert into subscribers(email, source) values($1,'admin') on conflict do nothing", [e])).rowCount;
  flash(BACK, `${n} new subscriber(s) added.`);
}
export async function sendCampaign(fd: FormData) {
  const user = await requireStaff("promos");
  const subject = str(fd, "subject", 200), body = str(fd, "body", 20000);
  if (!subject || !body) flash(BACK, "Subject and message are required.", "error");
  const db = await getDb();
  const { rows } = await db.query<{ email: string }>("select email from subscribers where status = 'subscribed'");
  let sent = 0;
  for (const r of rows) if (await sendEmail({ to: r.email, kind: "newsletter", subject, text: body, html: `<div style="font-family:Arial,sans-serif;white-space:pre-wrap">${body.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</div>` })) sent++;
  await audit(user.id, "newsletter.send", "newsletter", null, undefined, { subject, recipients: rows.length });
  flash(BACK, `Sent to ${sent} of ${rows.length} subscriber(s).`, sent === rows.length ? "ok" : "warn");
}
