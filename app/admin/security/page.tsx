import { Card, Notice, PageHead, btn, btnGhost, input } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { blockIp, revokeSessions, saveSecurity, unblockIp, unlockUser } from "./actions";

export default async function Security({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("security");
  const sp = await searchParams;
  const db = await getDb();
  const sec = (await db.query<{ value: { enforce2fa?: boolean } }>("select value from settings where key = 'security'")).rows[0]?.value ?? {};
  const blocks = (await db.query<{ ip: string; reason: string; created_at: Date }>("select * from ip_blocks order by created_at desc")).rows;
  const fails = (await db.query<{ at: Date; ip: string | null; email: string | null }>("select a.at, a.ip, u.email from audit_logs a left join users u on u.id = a.user_id where a.action = 'login.failed' order by a.at desc limit 20")).rows;
  const users = (await db.query<{ id: string; email: string; role: string; totp_enabled: boolean; sessions: number; locked: boolean; last_login_at: Date | null }>(
    `select u.id, u.email, u.role, u.totp_enabled, (select count(*) from sessions s where s.user_id = u.id and s.expires_at > now())::int sessions, (u.locked_until > now()) as locked, u.last_login_at from users u where u.role <> 'customer' and u.trashed_at is null order by u.email`)).rows;
  return (
    <div><PageHead title="Security" /><Notice sp={sp} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Policy"><form action={saveSecurity} className="space-y-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enforce2fa" defaultChecked={!!sec.enforce2fa} /> Require two-factor authentication for all staff</label><p className="text-xs text-ink-600">Staff without 2FA are redirected to their profile to set it up. Sign-in is also rate-limited (10 attempts per email / 30 per IP per 15 minutes) and accounts lock after repeated failures.</p><button className={btn}>Save</button></form></Card>
        <Card title="Blocked IP addresses"><form action={blockIp} className="mb-3 flex flex-wrap gap-2"><input name="ip" placeholder="IP address" className={input} aria-label="IP" /><input name="reason" placeholder="Reason" className={input} aria-label="Reason" /><button className={btn}>Block</button></form>
          <ul className="space-y-1 text-sm">{blocks.length === 0 && <li className="text-ink-600">No blocked addresses.</li>}{blocks.map((b) => <li key={b.ip} className="flex items-center justify-between"><span><code>{b.ip}</code> <span className="text-ink-600">{b.reason}</span></span><form action={unblockIp}><input type="hidden" name="ip" value={b.ip} /><button className="text-navy-700 underline">Unblock</button></form></li>)}</ul></Card>
        <Card title="Staff accounts" className="lg:col-span-2"><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">User</th><th>Role</th><th>2FA</th><th>Last login</th><th>Sessions</th><th /></tr></thead>
          <tbody>{users.map((u) => <tr key={u.id} className="border-b border-line"><td className="py-1.5">{u.email}{u.locked && <span className="ml-1 text-danger">locked</span>}</td><td>{u.role}</td><td>{u.totp_enabled ? "On" : <span className="text-amber-700">Off</span>}</td><td>{u.last_login_at ? when(u.last_login_at) : "never"}</td><td>{u.sessions}</td>
            <td className="flex gap-2">{u.sessions > 0 && <form action={revokeSessions}><input type="hidden" name="user" value={u.id} /><button className={btnGhost}>Sign out everywhere</button></form>}{u.locked && <form action={unlockUser}><input type="hidden" name="user" value={u.id} /><button className={btnGhost}>Unlock</button></form>}</td></tr>)}</tbody></table></Card>
        <Card title="Recent failed sign-ins" className="lg:col-span-2"><ul className="space-y-1 text-sm">{fails.length === 0 && <li className="text-ink-600">None recorded.</li>}{fails.map((f, i) => <li key={i}>{when(f.at)} · {f.email ?? "unknown"} · <code>{f.ip}</code></li>)}</ul></Card>
      </div>
    </div>
  );
}
