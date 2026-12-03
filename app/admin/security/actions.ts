"use server";

import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, str } from "@/lib/server/kit";

const B = "/admin/security";
export async function saveSecurity(fd: FormData) {
  const user = await requireStaff("security");
  await (await getDb()).query("insert into settings(key, value) values('security', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [JSON.stringify({ enforce2fa: bool(fd, "enforce2fa") })]);
  await audit(user.id, "security.save", "settings", "security");
  flash(B, "Security settings saved.");
}
export async function blockIp(fd: FormData) {
  const user = await requireStaff("security");
  const ip = str(fd, "ip", 60);
  if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) flash(B, "Enter a valid IP address.", "error");
  await (await getDb()).query("insert into ip_blocks(ip, reason) values($1,$2) on conflict (ip) do update set reason = excluded.reason", [ip, str(fd, "reason", 200)]);
  await audit(user.id, "security.block_ip", "ip", ip);
  flash(B, `${ip} is blocked from signing in.`);
}
export async function unblockIp(fd: FormData) {
  await requireStaff("security");
  await (await getDb()).query("delete from ip_blocks where ip = $1", [str(fd, "ip", 60)]);
  flash(B, "Unblocked.");
}
export async function revokeSessions(fd: FormData) {
  const user = await requireStaff("security");
  const uid = str(fd, "user", 40);
  const r = await (await getDb()).query("delete from sessions where user_id = $1 and ($1 <> $2::text)", [uid, user.id]);
  await audit(user.id, "security.revoke_sessions", "user", uid);
  flash(B, `${r.rowCount} session(s) signed out.`);
}
export async function unlockUser(fd: FormData) {
  await requireStaff("security");
  await (await getDb()).query("update users set failed_logins = 0, locked_until = null where id = $1", [str(fd, "user", 40)]);
  flash(B, "Account unlocked.");
}
