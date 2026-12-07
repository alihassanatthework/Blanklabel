import { ADDONS } from "@/lib/admin/addons";
import Link from "next/link";
import { Card, Field, Notice, PageHead, btn, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getAppearance } from "@/lib/server/appearance";
import type { SP } from "@/lib/server/kit";
import { saveIntegrations } from "./actions";

const Status = ({ ok, on, off }: { ok: boolean; on: string; off: string }) => <span className={ok ? "text-teal-700" : "text-amber-700"}>{ok ? `✓ ${on}` : `! ${off}`}</span>;
export default async function Integrations({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("settings");
  const sp = await searchParams;
  const a = await getAppearance();
  return (
    <div><PageHead title="Integrations" /><Notice sp={sp} />
      <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
        <Card title="Analytics & pixels"><form action={saveIntegrations} className="space-y-3"><Field label="Google Analytics 4 measurement ID"><input name="ga4" defaultValue={a.ga4} placeholder="G-XXXXXXXXXX" className={input} /></Field><Field label="Google Tag Manager container"><input name="gtm" defaultValue={a.gtm} placeholder="GTM-XXXXXXX" className={input} /></Field><Field label="Meta (Facebook) Pixel ID"><input name="metaPixel" defaultValue={a.metaPixel} className={input} /></Field><button className={btn}>Save</button><p className="text-xs text-ink-600">Scripts load site-wide after the page is interactive. Use Tag Manager for anything else.</p></form></Card>
        <Card title="Connected services"><ul className="space-y-2 text-sm">
          <li><b>Stripe</b> · <Status ok={!!process.env.STRIPE_SECRET_KEY} on="connected" off="not configured (mock payments)" /></li>
          <li><b>Resend (email)</b> · <Status ok={!!process.env.RESEND_API_KEY} on="connected" off="not configured (emails logged only)" /></li>
          <li><b>Cloudflare Turnstile</b> · <Status ok={!!process.env.TURNSTILE_SECRET_KEY} on="enabled" off="off (honeypot + rate limit)" /></li>
          <li><b>Cron secret</b> · <Status ok={!!process.env.CRON_SECRET} on="set" off="missing (scheduled actions will not run)" /></li>
        </ul><p className="mt-3 text-xs text-ink-600">Keys are server environment variables: they are never stored in the database or shown here.</p></Card>
        <Card title="Developer"><ul className="space-y-1 text-sm text-navy-700">{ADDONS.tools && <><li><Link className="hover:underline" href="/admin/tools/api-keys">REST API keys</Link></li><li><Link className="hover:underline" href="/admin/tools/webhooks">Webhooks</Link></li></>}<li><Link className="hover:underline" href="/admin/forms">Forms &amp; submissions endpoint</Link></li></ul></Card>
      </div>
    </div>
  );
}
