import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Field, Notice, PageHead, btn, input, textarea } from "@/components/admin/kit";
import { ADDONS } from "@/lib/admin/addons";
import { GROUPS, type SField } from "@/lib/admin/settings-schema";
import { requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";
import { findGroup, getVal, groupFields, keysOf, loadKeys } from "@/lib/server/settings-store";
import { saveSettingsGroup } from "./actions";

const blogOnly = (slug: string) => !ADDONS.blog && (slug === "reading" || slug === "discussion");
const centsToDollars = (c: unknown) => (Number(c ?? 0) / 100).toFixed(2);
function Control({ f, v }: { f: SField; v: unknown }) {
  switch (f.type) {
    case "bool": return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={f.name} defaultChecked={!!v} /> {f.label}{f.hint && <span className="text-xs text-ink-600"> - {f.hint}</span>}</label>;
    case "textarea": return <Field label={f.label} hint={f.hint} className="sm:col-span-2"><textarea name={f.name} rows={4} defaultValue={String(v ?? "")} className={textarea} /></Field>;
    case "select": return <Field label={f.label} hint={f.hint}><select name={f.name} defaultValue={String(v ?? "")} className={input}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
    case "number": return <Field label={f.label} hint={f.hint}><input type="number" step="any" name={f.name} min={f.min} max={f.max} defaultValue={v === null || v === undefined ? "" : String(v)} className={input} /></Field>;
    case "money": return <Field label={f.label} hint={f.hint}><div className="flex items-center gap-1"><span>$</span><input name={f.name} inputMode="decimal" defaultValue={centsToDollars(v)} className={input} /></div></Field>;
    case "list": return <Field label={f.label} hint={f.hint}><input name={f.name} defaultValue={Array.isArray(v) ? v.join(", ") : ""} className={input} /></Field>;
    case "rates": return <Field label={f.label} hint={f.hint} className="sm:col-span-2"><textarea name={f.name} rows={8} defaultValue={Object.entries((v ?? {}) as Record<string, number>).map(([s, r]) => `${s}=${+(r * 100).toFixed(4)}`).join("\n")} className={`${textarea} font-mono`} /></Field>;
    default: return <Field label={f.label} hint={f.hint}><input type={f.type === "text" ? "text" : f.type} name={f.name} defaultValue={String(v ?? "")} className={input} /></Field>;
  }
}

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ group?: string[] }>; searchParams: Promise<SP> }) {
  await requireStaff("settings");
  const slug = ((await params).group ?? []).join("/");
  const g = findGroup(slug);
  if (!g || blogOnly(slug)) notFound();
  const sp = await searchParams;
  const all = await loadKeys(keysOf(g));
  void groupFields;
  return (
    <div>
      <PageHead title={`${slug.startsWith("store") ? "Store settings" : "Settings"}: ${g.title}`} />
      <nav className="mb-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">{GROUPS.filter((x) => !blogOnly(x.slug)).map((x) => <Link key={x.slug} href={`/admin/settings${x.slug ? `/${x.slug}` : ""}`} className={x.slug === slug ? "font-bold text-navy-900" : "text-navy-700 hover:underline"}>{x.title}</Link>)}<Link href="/admin/settings/store/emails" className="text-navy-700 hover:underline">Emails</Link></nav>
      <Notice sp={sp} />
      <form action={saveSettingsGroup} className="max-w-3xl space-y-5">
        <input type="hidden" name="group" value={slug} />
        {g.sections.map((s, i) => (
          <Card key={i} title={s.title}>
            {s.intro && <p className="mb-3 text-sm text-ink-600">{s.intro}</p>}
            <div className="grid gap-4 sm:grid-cols-2">{s.fields.map((f) => <Control key={f.name} f={f} v={getVal(all, f.name)} />)}</div>
          </Card>
        ))}
        <button className={btn}>Save changes</button>
      </form>
    </div>
  );
}
