import { notFound } from "next/navigation";
import { Card, Field, Notice, PageHead, btn, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { saveForm } from "../actions";

interface F { label: string; type: string; required: boolean; options?: string[] }
export default async function FormEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("forms");
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === "new";
  const f = isNew ? null : (await (await getDb()).query<{ id: number; name: string; slug: string; fields: F[]; notify_email: string; success_message: string; active: boolean }>("select * from forms where id = $1", [Number(id) || 0])).rows[0];
  if (!isNew && !f) notFound();
  const fields: Partial<F>[] = [...(f?.fields ?? [])];
  while (fields.length < 8) fields.push({});
  return (
    <div>
      <PageHead title={isNew ? "Add form" : `Form: ${f!.name}`} />
      <Notice sp={sp} />
      <form action={saveForm} className="grid max-w-3xl gap-5">
        <input type="hidden" name="id" value={isNew ? "" : id} />
        <Card title="Settings"><div className="grid gap-3 sm:grid-cols-2">
          <Field label="Form name"><input name="name" defaultValue={f?.name ?? ""} className={input} /></Field>
          <Field label="Notify email" hint="Blank = staff email"><input name="notify" defaultValue={f?.notify_email ?? ""} className={input} /></Field>
          <Field label="Success message" className="sm:col-span-2"><input name="success" defaultValue={f?.success_message ?? "Thanks - we received your message."} className={input} /></Field></div>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={f?.active ?? true} /> Accepting submissions</label>
          {f && <p className="mt-3 text-sm text-ink-600">Submit with <code>POST /api/forms/submit/{f.slug}</code> (JSON body with the field names below; include a hidden empty <code>website</code> honeypot).</p>}
        </Card>
        <Card title="Fields"><p className="mb-2 text-xs text-ink-600">Leave the label empty to remove a field. For dropdowns enter options separated by commas.</p>
          <div className="space-y-2">{fields.map((x, i) => <div key={i} className="grid grid-cols-[1fr_8rem_1fr_auto] items-center gap-2"><input name={`label${i}`} defaultValue={x.label ?? ""} placeholder="Label" className={input} aria-label="Label" />
            <select name={`type${i}`} defaultValue={x.type ?? "text"} className={input} aria-label="Type">{["text", "email", "textarea", "select", "checkbox"].map((t) => <option key={t}>{t}</option>)}</select>
            <input name={`opts${i}`} defaultValue={(x.options ?? []).join(", ")} placeholder="Options (dropdown)" className={input} aria-label="Options" />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" name={`req${i}`} defaultChecked={!!x.required} /> Required</label></div>)}</div></Card>
        <div><button className={btn}>Save form</button></div>
      </form>
    </div>
  );
}
