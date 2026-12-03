import { Card, PageHead } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

export default async function Health() {
  await requireStaff("tools");
  const db = await getDb();
  const one = async <T,>(sql: string) => (await db.query<T>(sql)).rows[0];
  const [admins, media, failed, backup, stuck, lowdesc] = await Promise.all([
    one<{ n: number; with2fa: number }>("select count(*)::int n, count(*) filter (where totp_enabled)::int with2fa from users where role = 'admin' and trashed_at is null"),
    one<{ bytes: number; n: number }>("select coalesce(sum(size),0)::bigint::int bytes, count(*)::int n from media where status <> 'trash'"),
    one<{ n: number }>("select count(*)::int n from jobs where status = 'failed'"),
    one<{ at: Date | null }>("select max(created_at) at from backups"),
    one<{ n: number }>("select count(*)::int n from orders where status = 'pending_payment' and expires_at < now() - interval '1 hour'"),
    one<{ n: number }>("select count(*)::int n from products where status = 'published' and coalesce(data->>'description','') = ''"),
  ]);
  type C = { ok: boolean; level: "critical" | "recommended" | "good"; label: string; help: string };
  const checks: C[] = [
    { ok: true, level: "good", label: "Database connection works", help: "" },
    { ok: !!process.env.RESEND_API_KEY, level: "critical", label: "Email provider (Resend) configured", help: "Without RESEND_API_KEY, order emails are only logged on the server." },
    { ok: !!process.env.STRIPE_SECRET_KEY, level: "critical", label: "Stripe configured", help: "Without Stripe keys the mock payment provider is used and live checkout is disabled." },
    { ok: !!process.env.CRON_SECRET, level: "critical", label: "CRON_SECRET set", help: "Needed for the scheduled job endpoint (stock expiry, scheduled publishing, backups)." },
    { ok: process.env.SITE_ENV === "production", level: "recommended", label: "SITE_ENV=production (search indexing allowed)", help: "While not production the site asks search engines not to index it." },
    { ok: !!process.env.NEXT_PUBLIC_SITE_URL, level: "recommended", label: "NEXT_PUBLIC_SITE_URL set", help: "Used for absolute links in emails and the sitemap." },
    { ok: !!process.env.TURNSTILE_SECRET_KEY, level: "recommended", label: "Bot protection (Turnstile) configured", help: "Contact form falls back to honeypot + rate limiting." },
    { ok: admins.n > 0 && admins.with2fa === admins.n, level: "recommended", label: "Every administrator has two-factor authentication", help: `${admins.with2fa} of ${admins.n} administrators use 2FA.` },
    { ok: !!backup.at && Date.now() - new Date(backup.at).getTime() < 8 * 86400000, level: "recommended", label: "A backup was made in the last 7 days", help: "Create one under Backups." },
    { ok: failed.n === 0, level: "recommended", label: "No failed scheduled actions", help: `${failed.n} failed action(s). See Tools → Scheduled actions.` },
    { ok: stuck.n === 0, level: "recommended", label: "No stale unpaid orders", help: `${stuck.n} unpaid order(s) older than their reservation. The cron job cancels them.` },
    { ok: lowdesc.n === 0, level: "recommended", label: "Published products all have descriptions", help: `${lowdesc.n} product(s) have no description.` },
  ];
  const bad = checks.filter((c) => !c.ok);
  return (
    <div>
      <PageHead title="Site health" />
      <Card className="mb-4"><p className="text-lg font-semibold">{bad.length === 0 ? "Everything looks good." : `${bad.filter((c) => c.level === "critical").length} critical and ${bad.filter((c) => c.level === "recommended").length} recommended improvement(s).`}</p><p className="mt-1 text-sm text-ink-600">Media library: {media.n} files, {(media.bytes / 1048576).toFixed(1)} MB stored in the database.</p></Card>
      <Card><ul className="divide-y divide-line text-sm">{checks.map((c) => <li key={c.label} className="py-2.5"><span className={c.ok ? "text-teal-700" : c.level === "critical" ? "text-danger" : "text-amber-700"}>{c.ok ? "✓" : c.level === "critical" ? "✕" : "!"}</span> <b>{c.label}</b>{!c.ok && c.help && <p className="ml-5 text-ink-600">{c.help}</p>}</li>)}</ul></Card>
    </div>
  );
}
