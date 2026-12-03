"use server";

import { requireStaff } from "@/lib/server/auth";
import { parseCsv } from "@/lib/server/csv";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, idsFrom, str } from "@/lib/server/kit";

const BACK = "/admin/redirects";
const okTo = (t: string) => /^(\/[^\s]*|https?:\/\/[^\s]+)$/.test(t);
const norm = (p: string, rx: boolean) => (rx ? p : p.toLowerCase().replace(/\/+$/, "") || "/");

export async function saveRedirectRule(fd: FormData) {
  const user = await requireStaff("content");
  const rx = bool(fd, "regex"), from = norm(str(fd, "from", 300), rx), to = str(fd, "to", 500), code = str(fd, "code") === "302" ? 302 : 301;
  if (!rx && !/^\/[^\s?#]*$/.test(from)) flash(BACK, "The old URL must start with / (no query or #).", "error");
  if (rx) { try { new RegExp(from); } catch { flash(BACK, "That regular expression is not valid.", "error"); } }
  if (!okTo(to)) flash(BACK, "The destination must be a path starting with / or a full URL.", "error");
  if (from === to) flash(BACK, "A redirect cannot point to itself.", "error");
  await (await getDb()).query("insert into redirects(from_path, to_path, code, is_regex, note) values($1,$2,$3,$4,$5) on conflict (from_path) do update set to_path = excluded.to_path, code = excluded.code, is_regex = excluded.is_regex, note = excluded.note", [from, to, code, rx, str(fd, "note", 200)]);
  await audit(user.id, "redirect.save", "redirect", from);
  flash(BACK, "Redirect saved.");
}
export async function bulkRedirects(fd: FormData) {
  await requireStaff("content");
  const op = str(fd, "op"), ids = idsFrom(fd);
  if (!ids.length) flash(BACK, "Select at least one redirect.", "warn");
  const db = await getDb();
  const r = op === "delete" ? await db.query("delete from redirects where from_path = any($1::text[])", [ids]) : op === "reset" ? await db.query("update redirects set hits = 0 where from_path = any($1::text[])", [ids]) : op === "301" || op === "302" ? await db.query("update redirects set code = $2 where from_path = any($1::text[])", [ids, Number(op)]) : null;
  if (!r) flash(BACK, "Choose an action.", "warn");
  flash(BACK, `${r!.rowCount} redirect(s) updated.`);
}
export async function importRedirects(fd: FormData) {
  const user = await requireStaff("content");
  const file = fd.get("file");
  const text = file instanceof File && file.size ? await file.text() : str(fd, "csv", 200000);
  const db = await getDb();
  let n = 0, bad = 0;
  for (const row of parseCsv(text)) {
    const [from, to, code] = row.map((c) => c.trim());
    if (!from || !to || from.toLowerCase() === "from" || from.toLowerCase() === "source") continue;
    const f = norm(from, false);
    if (!/^\/[^\s?#]*$/.test(f) || !okTo(to) || f === to) { bad++; continue; }
    await db.query("insert into redirects(from_path, to_path, code) values($1,$2,$3) on conflict (from_path) do update set to_path = excluded.to_path, code = excluded.code", [f, to, code === "302" ? 302 : 301]);
    n++;
  }
  await audit(user.id, "redirect.import", "redirect", null, undefined, { n, bad });
  flash(BACK, `${n} redirect(s) imported${bad ? `, ${bad} row(s) skipped` : ""}.`, bad ? "warn" : "ok");
}
export async function create404Redirect(fd: FormData) {
  const user = await requireStaff("content");
  const path = str(fd, "path", 400), to = str(fd, "to", 500);
  if (!okTo(to)) flash(`${BACK}/404`, "Enter a destination starting with / or https://", "error");
  const db = await getDb();
  await db.query("insert into redirects(from_path, to_path, code) values($1,$2,301) on conflict (from_path) do update set to_path = excluded.to_path", [path, to]);
  await db.query("delete from not_found_log where path = $1", [path]);
  await audit(user.id, "redirect.from404", "redirect", path);
  flash(`${BACK}/404`, `${path} now redirects to ${to}.`);
}
export async function clear404(fd: FormData) {
  await requireStaff("content");
  const db = await getDb();
  const path = str(fd, "path", 400);
  if (path) await db.query("delete from not_found_log where path = $1", [path]); else await db.query("delete from not_found_log");
  flash(`${BACK}/404`, "Cleared.");
}
