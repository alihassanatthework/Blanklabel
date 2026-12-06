import Link from "next/link";
import { Badge, Card, Field, Notice, PageHead, btn, btnGhost, input, textarea } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { TEMPLATE_DEFAULTS, emailsCfg, getTemplate, renderTemplate } from "@/lib/server/emails";
import { one, type SP } from "@/lib/server/kit";
import { resetTemplate, saveEmailBranding, saveTemplate, sendTestEmail } from "./actions";

const SAMPLE = { order_number: "BL-100123", customer_name: "Alex Sample", total: "$124.50", items: "2 × Sample Label - $124.50", order_url: "https://example.com/order", order_admin_url: "https://example.com/admin", refund_amount: "$20.00", note: "Sample note", link: "https://example.com/link", product: "Sample Label", sku: "SAMPLE-1", qty: "3", review_url: "https://example.com/review", rating: "5", author: "Alex S.", body: "Great labels, printed perfectly.", admin_url: "https://example.com/admin/products/reviews" };

export default async function Emails({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("settings");
  const sp = await searchParams;
  const open = one(sp.open);
  const c = await emailsCfg();
  const tpls = await Promise.all(TEMPLATE_DEFAULTS.map((t) => getTemplate(t.id)));
  const preview = open ? await renderTemplate(open, SAMPLE) : null;
  return (
    <div>
      <PageHead title="Store settings: Emails"><Link href="/admin/settings/store/inventory" className="text-sm text-navy-700 hover:underline">← Store settings</Link></PageHead>
      <Notice sp={sp} />
      <p className="mb-3 text-sm text-ink-600">Placeholders: {"{order_number} {customer_name} {total} {items} {order_url} {note} {refund_amount} {site}"}; review emails also use {"{review_url}"}, and the new-review notice uses {"{product} {rating} {author} {body} {admin_url}"}. Emails are logged to the server console until RESEND_API_KEY is set.</p>
      <div className="grid max-w-5xl gap-5">
        <Card title="Email templates">
          <ul className="divide-y divide-line">
            {tpls.map((t) => t && (
              <li key={t.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`?open=${t.id}`} className="font-semibold text-navy-900 hover:underline">{t.label}</Link>
                  <Badge tone={t.enabled ? "green" : "gray"}>{t.enabled ? "Enabled" : "Disabled"}</Badge><span className="text-xs text-ink-600">{t.to === "admin" ? `to ${t.recipient || "staff"}` : "to customer"}</span>
                </div>
                {open === t.id && (
                  <div className="mt-3 grid gap-4 lg:grid-cols-2">
                    <form action={saveTemplate} className="space-y-3">
                      <input type="hidden" name="id" value={t.id} />
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={t.enabled} /> Enable this email</label>
                      {t.to === "admin" && <Field label="Recipient(s)"><input name="recipient" type="email" defaultValue={t.recipient ?? ""} className={input} placeholder="Defaults to STAFF_EMAIL" /></Field>}
                      <Field label="Subject"><input name="subject" defaultValue={t.subject} className={input} /></Field>
                      <Field label="Email heading"><input name="heading" defaultValue={t.heading} className={input} /></Field>
                      <Field label="Body"><textarea name="body" rows={8} defaultValue={t.body} className={textarea} /></Field>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="plain" defaultChecked={t.plain} /> Plain text only</label>
                      <div className="flex gap-2"><button className={btn}>Save template</button></div>
                    </form>
                    <div className="space-y-3">
                      <div className="rounded-[10px] border border-line bg-white p-3"><p className="mb-1 text-xs font-semibold text-ink-600">Preview · {preview?.subject}</p><div dangerouslySetInnerHTML={{ __html: preview?.html ?? "" }} /></div>
                      <form action={sendTestEmail} className="flex gap-2"><input type="hidden" name="id" value={t.id} /><input name="to" type="email" placeholder="Send test to (default: you)" className={input} /><button className={btnGhost}>Send test</button></form>
                      <form action={resetTemplate}><input type="hidden" name="id" value={t.id} /><button className={btnGhost}>Reset to default</button></form>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Email appearance & sender">
          <form action={saveEmailBranding} className="grid gap-3 sm:grid-cols-2">
            <Field label="“From” name"><input name="fromName" defaultValue={c.fromName} className={input} /></Field>
            <Field label="“From” address" hint="Must be a verified sender at your email provider."><input name="fromAddress" defaultValue={c.fromAddress} className={input} /></Field>
            <Field label="Header image URL"><input name="headerImage" defaultValue={c.headerImage} className={input} /></Field>
            <Field label="Base colour"><input name="baseColor" defaultValue={c.baseColor} className={input} /></Field>
            <Field label="Footer text" className="sm:col-span-2"><textarea name="footer" rows={2} defaultValue={c.footer} className={textarea} /></Field>
            <div><button className={btn}>Save appearance</button></div>
          </form>
        </Card>
      </div>
    </div>
  );
}
