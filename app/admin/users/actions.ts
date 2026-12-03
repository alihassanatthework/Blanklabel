"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { allRoles, clearRoleCache, getCurrentUser, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { sendEmail, sendResetEmail, siteUrl } from "@/lib/server/email";
import { audit } from "@/lib/server/http";
import { bool, flash, idsFrom, str } from "@/lib/server/kit";
import { hashPassword, newToken, sha256, verifyPassword } from "@/lib/server/password";
import { newRecoveryCodes, newTotpSecret, verifyTotp } from "@/lib/server/totp";

const email = z.string().trim().toLowerCase().email().max(200);

async function roleExists(slug: string) {
  return (await allRoles()).has(slug);
}
async function adminCount(excludeIds: string[] = []) {
  const db = await getDb();
  const { rows } = await db.query<{ n: number }>("select count(*)::int as n from users where role = 'admin' and trashed_at is null and id <> all($1::uuid[])", [excludeIds]);
  return rows[0].n;
}

export async function createUser(fd: FormData) {
  const me = await requireStaff("users");
  const em = email.safeParse(fd.get("email"));
  if (!em.success) flash("/admin/users/new", "Enter a valid email address.", "error");
  const role = str(fd, "role", 40);
  if (!(await roleExists(role))) flash("/admin/users/new", "Choose a valid role.", "error");
  let username = str(fd, "username", 40).toLowerCase().replace(/[^a-z0-9._-]/g, "") || null;
  const db = await getDb();
  if (username && (await db.query("select 1 from users where lower(username) = $1", [username])).rows[0]) flash("/admin/users/new", "That username is taken.", "error");
  if (!username) username = null;
  const password = str(fd, "password", 200);
  if (password && password.length < 10) flash("/admin/users/new", "Use at least 10 characters for the password.", "error");
  const generated = newToken();
  const first = str(fd, "first_name", 60), last = str(fd, "last_name", 60);
  const name = `${first} ${last}`.trim() || username || em.data!.split("@")[0];
  const r = await db.query<{ id: string }>(
    `insert into users(email, password_hash, name, first_name, last_name, username, role, email_verified, display_name, website)
     values($1,$2,$3,$4,$5,$6,$7,true,$8,$9) on conflict (email) do nothing returning id`,
    [em.data, await hashPassword(password || generated), name, first, last, username, role, name, str(fd, "website", 200)],
  );
  if (!r.rows[0]) flash("/admin/users/new", "A user with that email already exists.", "error");
  const id = r.rows[0].id;
  if (bool(fd, "welcome")) {
    const token = newToken();
    await db.query(`insert into user_tokens(token_hash, user_id, kind, expires_at) values($1,$2,'reset', now() + interval '7 days')`, [sha256(token), id]);
    await sendEmail({
      to: em.data!, kind: "welcome", subject: "Your BlankLabels admin account",
      html: `<p>An account was created for you (${role}).</p><p><a href="${siteUrl()}/reset-password?token=${token}">Set your password</a> (link valid 7 days).</p>`,
      text: `An account was created for you (${role}). Set your password: ${siteUrl()}/reset-password?token=${token}`,
    });
  }
  await audit(me.id, "user.create", "user", id, undefined, { email: em.data, role });
  flash(`/admin/users/${id}`, "User created.");
}

export async function updateUser(fd: FormData) {
  const me = await requireStaff("users");
  const id = str(fd, "id", 40);
  const db = await getDb();
  const { rows } = await db.query<{ role: string; email: string }>("select role, email from users where id = $1", [id]);
  const cur = rows[0];
  if (!cur) flash("/admin/users", "User not found.", "error");
  const back = `/admin/users/${id}`;
  const role = str(fd, "role", 40);
  if (!(await roleExists(role))) flash(back, "Choose a valid role.", "error");
  if (id === me.id && role !== cur.role) flash(back, "You cannot change your own role.", "error");
  if (cur.role === "admin" && role !== "admin" && (await adminCount([id])) === 0) flash(back, "There must be at least one administrator.", "error");
  const em = email.safeParse(fd.get("email"));
  if (!em.success) flash(back, "Enter a valid email address.", "error");
  const username = str(fd, "username", 40).toLowerCase().replace(/[^a-z0-9._-]/g, "") || null;
  if (username && (await db.query("select 1 from users where lower(username) = $1 and id <> $2", [username, id])).rows[0]) flash(back, "That username is taken.", "error");
  const first = str(fd, "first_name", 60), last = str(fd, "last_name", 60);
  const name = `${first} ${last}`.trim() || username || em.data!.split("@")[0];
  const display = str(fd, "display_name", 80) || name;
  try {
    await db.query(
      `update users set email=$2, username=$3, first_name=$4, last_name=$5, nickname=$6, display_name=$7, name=$8, website=$9, bio=$10, role=$11,
         color_scheme=$12, phone=$13, company=$14, avatar_id=$15, billing=$16::jsonb, shipping=$17::jsonb where id=$1`,
      [id, em.data, username, first, last, str(fd, "nickname", 60), display, name, str(fd, "website", 200), str(fd, "bio", 2000), role,
        str(fd, "color_scheme", 20) || "default", str(fd, "phone", 40) || null, str(fd, "company", 120) || null, Number(fd.get("avatar_id")) || null,
        JSON.stringify(addr(fd, "billing")), JSON.stringify(addr(fd, "shipping"))],
    );
  } catch {
    flash(back, "Could not save: that email is already in use.", "error");
  }
  const pw = str(fd, "password", 200);
  if (pw) {
    if (pw.length < 10) flash(back, "Password must be at least 10 characters.", "error");
    await db.query("update users set password_hash = $2 where id = $1", [id, await hashPassword(pw)]);
    if (id !== me.id) await db.query("delete from sessions where user_id = $1", [id]);
  }
  await audit(me.id, "user.update", "user", id, { role: cur.role }, { role });
  revalidatePath("/admin/users");
  flash(back, "User updated.");
}

function addr(fd: FormData, p: string) {
  const o: Record<string, string> = {};
  for (const k of ["first_name", "last_name", "company", "address1", "address2", "city", "state", "postcode", "country", "phone", "email"]) o[k] = str(fd, `${p}_${k}`, 120);
  return o;
}

export async function bulkUsers(fd: FormData) {
  const me = await requireStaff("users");
  const ids = idsFrom(fd);
  const op = str(fd, "op", 40);
  const back = str(fd, "back", 300) || "/admin/users";
  if (!ids.length || !op) flash(back, "Select users and an action.", "warn");
  const db = await getDb();
  if (op === "delete") flash(`/admin/users/delete?ids=${ids.join(",")}`, "Choose who receives the content of the deleted users.", "info");
  if (op.startsWith("role:")) {
    const role = op.slice(5);
    if (!(await roleExists(role))) flash(back, "Unknown role.", "error");
    const targets = ids.filter((i) => i !== me.id);
    if (role !== "admin" && (await adminCount(targets)) === 0) flash(back, "There must be at least one administrator.", "error");
    await db.query("update users set role = $2 where id = any($1::uuid[])", [targets, role]);
    await audit(me.id, "user.bulk-role", "user", null, undefined, { ids: targets, role });
    flash(back, `Role changed for ${targets.length} user(s).${ids.includes(me.id) ? " Your own role was not changed." : ""}`);
  }
  if (op === "reset") {
    const { rows } = await db.query<{ id: string; email: string }>("select id, email from users where id = any($1::uuid[])", [ids]);
    for (const u of rows) {
      const token = newToken();
      await db.query(`insert into user_tokens(token_hash, user_id, kind, expires_at) values($1,$2,'reset', now() + interval '1 hour')`, [sha256(token), u.id]);
      await sendResetEmail(u.email, token);
    }
    flash(back, `Password reset email sent to ${rows.length} user(s).`);
  }
  flash(back, "Unknown action.", "error");
}

export async function deleteUsers(fd: FormData) {
  const me = await requireStaff("users");
  const ids = str(fd, "ids", 4000).split(",").filter(Boolean);
  const reassign = str(fd, "reassign", 40);
  const mode = str(fd, "mode", 20); // reassign | trash
  const back = "/admin/users";
  if (ids.includes(me.id)) flash(back, "You cannot delete your own account.", "error");
  if ((await adminCount(ids)) === 0) flash(back, "There must be at least one administrator.", "error");
  if (mode === "reassign" && (!reassign || ids.includes(reassign))) flash(`/admin/users/delete?ids=${ids.join(",")}`, "Choose a user to receive their content.", "error");
  const db = await getDb();
  await db.tx(async (t) => {
    if (mode === "reassign") await t.query("update posts set author_id = $2 where author_id = any($1::uuid[])", [ids, reassign]);
    else await t.query("update posts set status = 'trash', trashed_at = now() where author_id = any($1::uuid[]) and status <> 'trash'", [ids]);
    await t.query("update orders set user_id = null where user_id = any($1::uuid[])", [ids]);
    await t.query("delete from users where id = any($1::uuid[])", [ids]);
  });
  await audit(me.id, "user.delete", "user", null, { ids }, { reassign: mode === "reassign" ? reassign : null });
  revalidatePath("/admin/users");
  flash(back, `${ids.length} user(s) deleted.`);
}

// ---- roles ----
export async function saveRole(fd: FormData) {
  await requireStaff("roles");
  const slug = str(fd, "slug", 40).toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const label = str(fd, "label", 60);
  if (!slug || !label) flash("/admin/roles", "A role needs a name and a slug.", "error");
  if (slug === "admin") flash("/admin/roles", "The Administrator role always has every capability.", "error");
  const caps = fd.getAll("caps").map(String);
  const db = await getDb();
  const builtin = ["manager", "editor", "author", "contributor", "content", "fulfilment", "subscriber", "customer"].includes(slug);
  await db.query(
    `insert into roles(slug, label, caps, builtin) values($1,$2,$3::jsonb,$4)
     on conflict (slug) do update set label = excluded.label, caps = excluded.caps`,
    [slug, label, JSON.stringify(caps), builtin],
  );
  clearRoleCache();
  flash("/admin/roles", "Role saved.");
}
export async function deleteRole(fd: FormData) {
  await requireStaff("roles");
  const slug = str(fd, "slug", 40);
  const db = await getDb();
  await db.query("update users set role = 'subscriber' where role = $1", [slug]);
  await db.query("delete from roles where slug = $1", [slug]);
  clearRoleCache();
  flash("/admin/roles", ["manager", "editor", "author", "contributor", "content", "fulfilment"].includes(slug) ? "Role reset to its defaults." : "Role deleted; its users are now Subscribers.");
}

// ---- profile: password, 2FA, sessions, application passwords ----
export async function changeMyPassword(fd: FormData) {
  const me = await requireStaff("dashboard");
  const cur = str(fd, "current", 200), pw = str(fd, "password", 200);
  const db = await getDb();
  const { rows } = await db.query<{ password_hash: string }>("select password_hash from users where id = $1", [me.id]);
  if (!(await verifyPassword(cur, rows[0].password_hash))) flash("/admin/profile", "Your current password is incorrect.", "error");
  if (pw.length < 10) flash("/admin/profile", "Use at least 10 characters.", "error");
  await db.query("update users set password_hash = $2 where id = $1", [me.id, await hashPassword(pw)]);
  await audit(me.id, "user.password", "user", me.id);
  flash("/admin/profile", "Password changed.");
}
export async function startTwoFactor() {
  const me = await requireStaff("dashboard");
  const db = await getDb();
  await db.query("update users set totp_secret = $2, totp_enabled = false where id = $1", [me.id, newTotpSecret()]);
  flash("/admin/profile", "Scan or enter the key in your authenticator app, then confirm with a code.", "info");
}
export async function confirmTwoFactor(fd: FormData) {
  const me = await requireStaff("dashboard");
  const db = await getDb();
  const { rows } = await db.query<{ totp_secret: string | null }>("select totp_secret from users where id = $1", [me.id]);
  if (!rows[0]?.totp_secret || !verifyTotp(rows[0].totp_secret, str(fd, "code", 12))) flash("/admin/profile", "That code is not correct. Try again.", "error");
  const codes = newRecoveryCodes();
  await db.query("update users set totp_enabled = true, recovery_codes = $2::jsonb where id = $1", [me.id, JSON.stringify(codes)]);
  await audit(me.id, "user.2fa-enable", "user", me.id);
  flash(`/admin/profile?codes=${codes.join(",")}`, "Two-factor authentication is on. Save your recovery codes now: they are shown once.", "warn");
}
export async function disableTwoFactor(fd: FormData) {
  const me = await requireStaff("dashboard");
  const db = await getDb();
  const { rows } = await db.query<{ password_hash: string }>("select password_hash from users where id = $1", [me.id]);
  if (!(await verifyPassword(str(fd, "password", 200), rows[0].password_hash))) flash("/admin/profile", "Password incorrect.", "error");
  await db.query("update users set totp_enabled = false, totp_secret = null, recovery_codes = '[]' where id = $1", [me.id]);
  await audit(me.id, "user.2fa-disable", "user", me.id);
  flash("/admin/profile", "Two-factor authentication is off.");
}
export async function logoutEverywhere() {
  const me = await requireStaff("dashboard");
  const db = await getDb();
  await db.query("delete from sessions where user_id = $1", [me.id]);
  const { endSession } = await import("@/lib/server/auth");
  await endSession();
  const { redirect } = await import("next/navigation");
  redirect("/login");
}
export async function revokeSession(fd: FormData) {
  const me = await requireStaff("dashboard");
  const db = await getDb();
  await db.query("delete from sessions where user_id = $1 and token_hash = $2", [me.id, str(fd, "hash", 100)]);
  flash("/admin/profile", "Session ended.");
}
export async function createAppPassword(fd: FormData) {
  const me = await requireStaff("dashboard");
  const name = str(fd, "name", 60);
  if (!name) flash("/admin/profile", "Name the application.", "error");
  const raw = newToken().slice(0, 24);
  const db = await getDb();
  await db.query(
    `update users set app_passwords = app_passwords || $2::jsonb where id = $1`,
    [me.id, JSON.stringify([{ id: sha256(raw).slice(0, 12), name, hash: sha256(raw), created: new Date().toISOString(), lastUsed: null }])],
  );
  flash(`/admin/profile?apppw=${raw}`, "Application password created. Copy it now: it is shown once.", "warn");
}
export async function revokeAppPassword(fd: FormData) {
  const me = await requireStaff("dashboard");
  const id = str(fd, "id", 20);
  const db = await getDb();
  const { rows } = await db.query<{ app_passwords: { id: string }[] }>("select app_passwords from users where id = $1", [me.id]);
  await db.query("update users set app_passwords = $2::jsonb where id = $1", [me.id, JSON.stringify((rows[0].app_passwords ?? []).filter((a) => a.id !== id))]);
  flash("/admin/profile", "Application password revoked.");
}
export async function sendReset(fd: FormData) {
  const me = await requireStaff("users");
  const id = str(fd, "id", 40);
  const db = await getDb();
  const { rows } = await db.query<{ email: string }>("select email from users where id = $1", [id]);
  if (rows[0]) {
    const token = newToken();
    await db.query(`insert into user_tokens(token_hash, user_id, kind, expires_at) values($1,$2,'reset', now() + interval '1 hour')`, [sha256(token), id]);
    await sendResetEmail(rows[0].email, token);
    await audit(me.id, "user.reset-link", "user", id);
  }
  flash(`/admin/users/${id}`, "Password reset email sent.");
}
export async function saveMyProfile(fd: FormData) {
  const me = await getCurrentUser();
  if (!me) return;
  const db = await getDb();
  const first = str(fd, "first_name", 60), last = str(fd, "last_name", 60);
  const name = `${first} ${last}`.trim() || me.name;
  await db.query(
    `update users set first_name=$2, last_name=$3, nickname=$4, display_name=$5, name=$6, website=$7, bio=$8, color_scheme=$9, phone=$10, avatar_id=$11 where id=$1`,
    [me.id, first, last, str(fd, "nickname", 60), str(fd, "display_name", 80) || name, name, str(fd, "website", 200), str(fd, "bio", 2000), str(fd, "color_scheme", 20) || "default", str(fd, "phone", 40) || null, Number(fd.get("avatar_id")) || null],
  );
  flash("/admin/profile", "Profile updated.");
}
