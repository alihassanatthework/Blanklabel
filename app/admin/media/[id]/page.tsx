import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/admin/CopyButton";
import { ImageEditor } from "@/components/admin/ImageEditor";
import { Card, Field, Notice, PageHead, btn, btnGhost, input, textarea } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { isImage, mediaUsage } from "@/lib/server/media";
import { saveMedia, trashOne } from "../actions";

export default async function MediaDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("media");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const m = (await db.query<{ id: number; title: string; alt: string; caption: string; description: string; filename: string; mime: string; size: number; width: number | null; height: number | null; created_at: Date; status: string; email: string | null }>(
    "select m.id, m.title, m.alt, m.caption, m.description, m.filename, m.mime, m.size, m.width, m.height, m.created_at, m.status, u.email from media m left join users u on u.id = m.uploaded_by where m.id = $1", [id])).rows[0];
  if (!m) notFound();
  const usage = await mediaUsage(id);
  const editable = isImage(m.mime) && m.mime !== "image/svg+xml";
  return (
    <div className="max-w-5xl">
      <PageHead title="Attachment details"><Link href="/admin/media" className={btnGhost + " inline-flex items-center"}>← Library</Link></PageHead>
      <Notice sp={await searchParams} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card>
            {isImage(m.mime) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/media/${id}/large`} alt={m.alt} className="max-h-[420px] rounded-[10px]" /> : <p className="text-sm">{m.filename} ({m.mime})</p>}
            <dl className="mt-3 grid grid-cols-2 gap-1 text-sm text-ink-600">
              <dt>File name</dt><dd>{m.filename}</dd><dt>Type</dt><dd>{m.mime}</dd><dt>Size</dt><dd>{Math.round(m.size / 1024)} KB</dd>
              {m.width && (<><dt>Dimensions</dt><dd>{m.width} × {m.height}</dd></>)}
              <dt>Uploaded</dt><dd>{when(m.created_at)} {m.email ? `by ${m.email}` : ""}</dd>
            </dl>
          </Card>
          {editable && <Card title="Edit image"><ImageEditor id={id} src={`/media/${id}/large`} /></Card>}
        </div>
        <div className="space-y-5">
          <Card title="Details">
            <form action={saveMedia} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <Field label="Title"><input name="title" defaultValue={m.title} className={input} /></Field>
              {isImage(m.mime) && <Field label="Alt text" hint="Describe the image for screen readers."><input name="alt" defaultValue={m.alt} className={input} /></Field>}
              <Field label="Caption"><textarea name="caption" rows={2} defaultValue={m.caption} className={textarea} /></Field>
              <Field label="Description"><textarea name="description" rows={3} defaultValue={m.description} className={textarea} /></Field>
              <button className={btn}>Update</button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <input readOnly value={`/media/${id}`} className={input} aria-label="File URL" />
              <CopyButton text={`/media/${id}`} label="Copy URL" />
            </div>
          </Card>
          <Card title={`Attached to (${usage.length})`}>
            {usage.length === 0 ? <p className="text-sm text-ink-600">Not used anywhere. Safe to delete.</p> : (
              <ul className="space-y-1 text-sm">{usage.map((u, i) => <li key={i}><span className="text-ink-600">{u.type}:</span> <Link className="text-navy-700 hover:underline" href={u.href}>{u.label}</Link></li>)}</ul>
            )}
            {m.status === "active" ? (
              <form action={trashOne} className="mt-3"><input type="hidden" name="id" value={id} /><button className="text-sm font-semibold text-danger hover:underline">Move to Trash{usage.length ? ` (used in ${usage.length} place${usage.length > 1 ? "s" : ""})` : ""}</button></form>
            ) : <p className="mt-3 text-sm text-ink-600">This item is in the Trash.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
