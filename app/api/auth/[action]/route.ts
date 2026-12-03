import { NextResponse } from "next/server";
import { z } from "zod";
import { endSession, getCurrentUser, startSession } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { sendResetEmail, sendVerifyEmail } from "@/lib/server/email";
import { audit, clientIp, fail, parseBody, rateLimit, sameOrigin } from "@/lib/server/http";
import { hashPassword, newToken, sha256, verifyPassword } from "@/lib/server/password";
import { verifyTotp } from "@/lib/server/totp";

export const runtime = "nodejs";

const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(200);
const password = z.string().min(10, "Use at least 10 characters").max(200);

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  email,
  password,
  company: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
  website: z.string().max(0).optional(), // honeypot
});
const loginSchema = z.object({ email, password: z.string().min(1).max(200), code: z.string().trim().max(40).optional() });
const forgotSchema = z.object({ email });
const resetSchema = z.object({ token: z.string().min(10).max(200), password });
const verifySchema = z.object({ token: z.string().min(10).max(200) });

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

export async function GET(_req: Request, ctx: { params: Promise<{ action: string }> }) {
  if ((await ctx.params).action !== "me") return fail(404, "Not found");
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function POST(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const ip = clientIp(req);
  const db = await getDb();

  switch (action) {
    case "register": {
      if (!(await rateLimit(`register:${ip}`, 10, 3600))) return fail(429, "Too many attempts. Try again later.");
      const p = await parseBody(req, registerSchema);
      if ("res" in p) return p.res;
      const d = p.data;
      if (d.website) return NextResponse.json({ ok: true }); // bot: pretend success
      const hash = await hashPassword(d.password);
      const { rows } = await db.query<{ id: string }>(
        `insert into users(email, password_hash, name, company, phone) values($1,$2,$3,$4,$5) on conflict (email) do nothing returning id`,
        [d.email, hash, d.name, d.company || null, d.phone || null],
      );
      if (!rows[0]) return fail(409, "An account with that email already exists. Try signing in.", { fields: { email: "Already registered" } });
      const token = newToken();
      await db.query(`insert into user_tokens(token_hash, user_id, kind, expires_at) values($1,$2,'verify', now() + interval '48 hours')`, [sha256(token), rows[0].id]);
      await sendVerifyEmail(d.email, token);
      await startSession(rows[0].id);
      return NextResponse.json({ ok: true });
    }

    case "login": {
      const p = await parseBody(req, loginSchema);
      if ("res" in p) return p.res;
      const { email: em, password: pw, code } = p.data;
      const blocked = await db.query("select 1 from ip_blocks where ip = $1", [ip]);
      if (blocked.rows[0]) return fail(403, "Access from this address is blocked.");
      if (!(await rateLimit(`login:${ip}`, 30, 900)) || !(await rateLimit(`login:${em}`, 10, 900))) return fail(429, "Too many sign-in attempts. Try again in a few minutes.");
      const { rows } = await db.query<{ id: string; password_hash: string; failed_logins: number; locked_until: Date | null; totp_enabled: boolean; totp_secret: string | null; recovery_codes: string[] }>(
        "select id, password_hash, failed_logins, locked_until, totp_enabled, totp_secret, recovery_codes from users where email = $1 and trashed_at is null",
        [em],
      );
      const u = rows[0];
      const generic = () => fail(401, "Incorrect email or password.");
      if (!u) {
        await hashPassword(pw); // keep timing similar for unknown emails
        return generic();
      }
      if (u.locked_until && new Date(u.locked_until) > new Date()) return fail(423, `Account locked after repeated failures. Try again in ${LOCK_MINUTES} minutes or reset your password.`);
      if (!(await verifyPassword(pw, u.password_hash))) {
        await db.query(
          `update users set failed_logins = failed_logins + 1,
             locked_until = case when failed_logins + 1 >= $2 then now() + ($3 || ' minutes')::interval else locked_until end
           where id = $1`,
          [u.id, MAX_FAILS, String(LOCK_MINUTES)],
        );
        await audit(u.id, "login.failed", "user", u.id, undefined, undefined, ip);
        return generic();
      }
      if (u.totp_enabled && u.totp_secret) {
        if (!code) return fail(401, "Enter the 6-digit code from your authenticator app.", { needs2fa: true });
        const recovery = (u.recovery_codes ?? []).includes(code.toLowerCase());
        if (!verifyTotp(u.totp_secret, code) && !recovery) return fail(401, "That code is not correct.", { needs2fa: true });
        if (recovery) await db.query("update users set recovery_codes = recovery_codes - $2 where id = $1", [u.id, code.toLowerCase()]);
      }
      await db.query("update users set failed_logins = 0, locked_until = null, last_login_at = now() where id = $1", [u.id]);
      await audit(u.id, "login", "user", u.id, undefined, undefined, ip);
      await startSession(u.id, { ua: req.headers.get("user-agent"), ip });
      return NextResponse.json({ ok: true });
    }

    case "logout":
      await endSession();
      return NextResponse.json({ ok: true });

    case "forgot": {
      if (!(await rateLimit(`forgot:${ip}`, 5, 3600))) return fail(429, "Too many requests. Try again later.");
      const p = await parseBody(req, forgotSchema);
      if ("res" in p) return p.res;
      const { rows } = await db.query<{ id: string }>("select id from users where email = $1", [p.data.email]);
      if (rows[0]) {
        const token = newToken();
        await db.query(`insert into user_tokens(token_hash, user_id, kind, expires_at) values($1,$2,'reset', now() + interval '1 hour')`, [sha256(token), rows[0].id]);
        await sendResetEmail(p.data.email, token);
      }
      return NextResponse.json({ ok: true }); // same answer whether or not the account exists
    }

    case "reset": {
      if (!(await rateLimit(`reset:${ip}`, 10, 3600))) return fail(429, "Too many attempts.");
      const p = await parseBody(req, resetSchema);
      if ("res" in p) return p.res;
      const hash = await hashPassword(p.data.password);
      const done = await db.tx(async (t) => {
        const r = await t.query<{ user_id: string }>(
          `update user_tokens set used_at = now() where token_hash = $1 and kind = 'reset' and used_at is null and expires_at > now() returning user_id`,
          [sha256(p.data.token)],
        );
        if (!r.rows[0]) return false;
        await t.query("update users set password_hash = $2, failed_logins = 0, locked_until = null where id = $1", [r.rows[0].user_id, hash]);
        await t.query("delete from sessions where user_id = $1", [r.rows[0].user_id]); // sign out everywhere
        return true;
      });
      if (!done) return fail(400, "This reset link is invalid or has expired.");
      return NextResponse.json({ ok: true });
    }

    case "verify": {
      const p = await parseBody(req, verifySchema);
      if ("res" in p) return p.res;
      const r = await db.query<{ user_id: string }>(
        `update user_tokens set used_at = now() where token_hash = $1 and kind = 'verify' and used_at is null and expires_at > now() returning user_id`,
        [sha256(p.data.token)],
      );
      if (!r.rows[0]) return fail(400, "This confirmation link is invalid or has expired.");
      const u = await db.query<{ email: string }>("update users set email_verified = true where id = $1 returning email", [r.rows[0].user_id]);
      // Only a verified owner of the address may see earlier guest orders placed with it.
      if (u.rows[0]) await db.query("update orders set user_id = $1 where email = $2 and user_id is null", [r.rows[0].user_id, u.rows[0].email]);
      await audit(r.rows[0].user_id, "verify-email", "user", r.rows[0].user_id);
      return NextResponse.json({ ok: true });
    }

    default:
      return fail(404, "Not found");
  }
}
