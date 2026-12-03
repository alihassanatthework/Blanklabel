import { Card, Field, Notice, PageHead, btn, btnGhost, input } from "@/components/admin/kit";
import { PasswordField } from "@/components/admin/PasswordField";
import { UserForm } from "@/components/admin/UserForm";
import { when } from "@/components/admin/ui";
import { allRoles, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { one, type SP } from "@/lib/server/kit";
import { otpauthUrl } from "@/lib/server/totp";
import { cookies } from "next/headers";
import { sha256 } from "@/lib/server/password";
import { changeMyPassword, confirmTwoFactor, createAppPassword, disableTwoFactor, logoutEverywhere, revokeAppPassword, revokeSession, saveMyProfile, startTwoFactor } from "../users/actions";

export default async function Profile({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireStaff("dashboard");
  const sp = await searchParams;
  const db = await getDb();
  const u = (await db.query<Record<string, never>>("select * from users where id = $1", [me.id])).rows[0] as Record<string, unknown>;
  const roles = [...(await allRoles()).entries()].map(([slug, r]) => ({ slug, label: r.label }));
  const sessions = (await db.query<{ token_hash: string; created_at: Date; user_agent: string | null; ip: string | null }>("select token_hash, created_at, user_agent, ip from sessions where user_id = $1 and expires_at > now() order by created_at desc", [me.id])).rows;
  const current = sha256((await cookies()).get("bl_session")?.value ?? "");
  const apps = (u.app_passwords as { id: string; name: string; created: string }[]) ?? [];
  const codes = one(sp.codes).split(",").filter(Boolean);
  const apppw = one(sp.apppw);
  const secret = !u.totp_enabled ? (u.totp_secret as string | null) : null;
  return (
    <div className="max-w-3xl space-y-5">
      <PageHead title="My profile" />
      <Notice sp={sp} />
      {codes.length > 0 && <Card title="Recovery codes"><p className="mb-2 text-sm">Store these somewhere safe. Each can be used once instead of an authentication code.</p><pre className="rounded bg-navy-50 p-3 text-sm">{codes.join("\n")}</pre></Card>}
      {apppw && <Card title="New application password"><pre className="rounded bg-navy-50 p-3 text-sm break-all">{apppw}</pre></Card>}
      <UserForm mode="profile" action={saveMyProfile} roles={roles} u={{ ...(u as object), id: undefined } as never} />
      <Card title="Change password">
        <form action={changeMyPassword} className="space-y-3">
          <Field label="Current password"><input name="current" type="password" required autoComplete="current-password" className={input} /></Field>
          <PasswordField label="New password" required />
          <button className={btn}>Change password</button>
        </form>
      </Card>
      <Card title="Two-factor authentication">
        {u.totp_enabled ? (
          <form action={disableTwoFactor} className="flex flex-wrap items-end gap-2">
            <p className="w-full text-sm text-teal-700">Two-factor authentication is on.</p>
            <Field label="Password to turn off"><input name="password" type="password" required className={input} /></Field>
            <button className={btnGhost}>Turn off</button>
          </form>
        ) : secret ? (
          <div className="space-y-3 text-sm">
            <p>Add this key to your authenticator app (Google Authenticator, 1Password, Authy…):</p>
            <pre className="rounded bg-navy-50 p-3 break-all">{secret}</pre>
            <p className="text-xs text-ink-600 break-all">{otpauthUrl(secret, me.email)}</p>
            <form action={confirmTwoFactor} className="flex items-end gap-2"><Field label="6-digit code"><input name="code" inputMode="numeric" autoComplete="one-time-code" required className={input} /></Field><button className={btn}>Confirm and enable</button></form>
          </div>
        ) : (
          <form action={startTwoFactor}><p className="mb-2 text-sm text-ink-600">Protect your account with a time-based code from an authenticator app.</p><button className={btn}>Set up two-factor authentication</button></form>
        )}
      </Card>
      <Card title="Sessions" right={<form action={logoutEverywhere}><button className="text-sm font-semibold text-danger hover:underline">Log out everywhere</button></form>}>
        <ul className="divide-y divide-line text-sm">
          {sessions.map((s) => (
            <li key={s.token_hash} className="flex items-center justify-between gap-3 py-2">
              <span>{s.user_agent?.slice(0, 70) ?? "Unknown device"} · {s.ip ?? "?"} · {when(s.created_at)}{s.token_hash === current && <strong className="ml-2 text-teal-700">This device</strong>}</span>
              {s.token_hash !== current && <form action={revokeSession}><input type="hidden" name="hash" value={s.token_hash} /><button className="text-navy-700 hover:underline">End</button></form>}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Application passwords">
        <p className="mb-2 text-xs text-ink-600">For scripts and integrations that need to act as you. Revoke any time.</p>
        <ul className="mb-3 divide-y divide-line text-sm">{apps.map((a) => <li key={a.id} className="flex items-center justify-between py-1.5"><span>{a.name} · {when(a.created)}</span><form action={revokeAppPassword}><input type="hidden" name="id" value={a.id} /><button className="text-danger hover:underline">Revoke</button></form></li>)}{apps.length === 0 && <li className="py-1.5 text-ink-600">None yet.</li>}</ul>
        <form action={createAppPassword} className="flex items-end gap-2"><Field label="Name"><input name="name" required className={input} /></Field><button className={btn}>Add</button></form>
      </Card>
    </div>
  );
}
