import { BlockEditor } from "@/components/admin/BlockEditor";
import { Card, Notice, PageHead, btn, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { SECTION_LABELS, homepageCfg } from "@/lib/server/homepage";
import { getDb } from "@/lib/server/db";
import { cfg } from "@/lib/server/config";
import type { SP } from "@/lib/server/kit";
import { saveHomepage } from "../actions";

export default async function HomepageBuilder({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("appearance");
  const sp = await searchParams;
  void homepageCfg; void getDb;
  const c = await cfg("homepage", { sections: [], blocks: [] } as { sections: { id: string; enabled: boolean; from?: string; to?: string }[]; blocks: never[] });
  const all = Object.keys(SECTION_LABELS);
  const saved = c.sections.filter((s) => SECTION_LABELS[s.id]);
  const rows = [...saved, ...all.filter((id) => !saved.some((s) => s.id === id)).map((id) => ({ id, enabled: id !== "cms", from: undefined, to: undefined }))];
  return (
    <div>
      <PageHead title="Homepage builder" />
      <Notice sp={sp} />
      <form action={saveHomepage} className="max-w-4xl space-y-5">
        <Card title="Sections"><p className="mb-3 text-sm text-ink-600">Lower numbers appear first. Optionally schedule a section to show only between two dates.</p>
          <table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Order</th><th>Section</th><th>Visible</th><th>From</th><th>To</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={r.id} className="border-b border-line"><td className="py-1.5"><input type="number" name={`order_${r.id}`} defaultValue={(i + 1) * 10} className={`${input} w-20`} aria-label={`Order of ${SECTION_LABELS[r.id]}`} /></td><td>{SECTION_LABELS[r.id]}</td><td><input type="checkbox" name={`on_${r.id}`} defaultChecked={r.enabled} aria-label={`Show ${SECTION_LABELS[r.id]}`} /></td>
              <td><input type="datetime-local" name={`from_${r.id}`} defaultValue={r.from ?? ""} className={input} aria-label="From" /></td><td><input type="datetime-local" name={`to_${r.id}`} defaultValue={r.to ?? ""} className={input} aria-label="To" /></td></tr>)}</tbody></table></Card>
        <Card title="Custom content section"><p className="mb-2 text-sm text-ink-600">Enable the “Custom content” section above to show these blocks on the homepage.</p><BlockEditor name="blocks" initial={c.blocks as never[]} allowHtml={false} /></Card>
        <div><button className={btn}>Save homepage</button></div>
      </form>
    </div>
  );
}
