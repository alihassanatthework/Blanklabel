import Link from "next/link";
import { DataTable, Notice, PageHead, RowActions, StatusTabs, Pager, SearchForm, btn, field, qs } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, one, screenPrefs, type SP } from "@/lib/server/kit";
import { isImage } from "@/lib/server/media";
import { bulkMedia } from "./actions";
import { UploadBox } from "./UploadBox";

interface Row { id: number; title: string; filename: string; mime: string; size: number; width: number | null; height: number | null; folder: string; created_at: Date; uploader: string | null }
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default async function MediaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("media");
  const sp = await searchParams;
  const view = one(sp.view) === "list" ? "list" : "grid";
  const lp = listParams(sp, { perPage: view === "grid" ? 36 : 20, sorts: ["date", "title", "size"], sort: "date", user, screen: "media" });
  const type = one(sp.type);
  const month = one(sp.month);
  const db = await getDb();
  const trash = lp.status === "trash";
  const where = [trash ? "m.status = 'trash'" : "m.status = 'active'"];
  const params: unknown[] = [];
  if (lp.q) { params.push(likeOf(lp.q)); where.push(`(m.title ilike $${params.length} or m.filename ilike $${params.length} or m.alt ilike $${params.length})`); }
  if (type === "image") where.push("m.mime like 'image/%'");
  if (type === "document") where.push("m.mime not like 'image/%' and m.mime not like 'video/%'");
  if (type === "video") where.push("m.mime like 'video/%'");
  if (month) { params.push(month); where.push(`m.folder = $${params.length}`); }
  const counts = (await db.query<{ a: number; t: number }>("select count(*) filter (where status='active')::int as a, count(*) filter (where status='trash')::int as t from media")).rows[0];
  const months = (await db.query<{ folder: string }>("select distinct folder from media where folder <> '' order by folder desc")).rows;
  const order = { date: "m.id", title: "m.title", size: "m.size" }[lp.sort];
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from media m where ${where.join(" and ")}`, params)).rows[0].n;
  const rows = (await db.query<Row>(
    `select m.id, m.title, m.filename, m.mime, m.size, m.width, m.height, m.folder, m.created_at, u.email as uploader
       from media m left join users u on u.id = m.uploaded_by where ${where.join(" and ")} order by ${order} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, params)).rows;
  const keep = { type, month, view };
  const prefs = screenPrefs(user, "media");
  const filters = (
    <>
      <input type="hidden" name="view" value={view} />
      <select name="type" defaultValue={type} className={field} aria-label="Type"><option value="">All media</option><option value="image">Images</option><option value="document">Documents</option><option value="video">Video</option></select>
      <select name="month" defaultValue={month} className={field} aria-label="Month"><option value="">All dates</option>{months.map((m) => <option key={m.folder} value={m.folder}>{m.folder}</option>)}</select>
    </>
  );
  const bulk = { action: bulkMedia, ops: trash ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }] : [{ value: "trash", label: "Move to Trash" }] };
  return (
    <div>
      <PageHead title="Media library">
        <Link href={qs("/admin/media", { ...keep, view: "grid", status: lp.status })} className={`${field} inline-flex items-center ${view === "grid" ? "bg-navy-700 text-white" : ""}`}>Grid</Link>
        <Link href={qs("/admin/media", { ...keep, view: "list", status: lp.status })} className={`${field} inline-flex items-center ${view === "list" ? "bg-navy-700 text-white" : ""}`}>List</Link>
      </PageHead>
      <Notice sp={sp} />
      {!trash && <details className="mb-4" open={!rows.length}><summary className={`${btn} inline-flex cursor-pointer items-center list-none`}>Add new media</summary><div className="mt-3"><UploadBox /></div></details>}
      {view === "list" ? (
        <DataTable<Row>
          base="/admin/media" lp={lp} rows={rows} total={total} rowId={(r) => r.id} bulk={bulk} screen="media" hidden={prefs.hidden} hiddenParams={keep} filters={filters}
          tabs={[{ key: "all", label: "All", count: counts.a }, { key: "trash", label: "Trash", count: counts.t }]} searchPlaceholder="Search media"
          cols={[
            { key: "file", label: "File", sort: "title", fixed: true, render: (r) => (
              <div className="flex gap-3">
                {isImage(r.mime) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/media/${r.id}/thumb`} alt="" className="size-12 rounded object-cover" /> : <span className="flex size-12 items-center justify-center rounded bg-navy-50 text-xs">{r.mime.split("/")[1]}</span>}
                <div><Link href={`/admin/media/${r.id}`} className="font-semibold text-navy-900 hover:underline">{r.title || r.filename}</Link><div className="text-xs text-ink-600">{r.filename}</div>
                  <RowActions><Link href={`/admin/media/${r.id}`}>Edit</Link><a href={`/media/${r.id}`} target="_blank">View</a></RowActions></div>
              </div>
            ) },
            { key: "type", label: "Type", render: (r) => r.mime },
            { key: "dim", label: "Dimensions", render: (r) => (r.width ? `${r.width}×${r.height}` : "–") },
            { key: "size", label: "Size", sort: "size", render: (r) => kb(r.size) },
            { key: "by", label: "Uploaded by", render: (r) => r.uploader ?? "–" },
            { key: "date", label: "Date", sort: "date", render: (r) => when(r.created_at) },
          ]}
        />
      ) : (
        <div>
          <StatusTabs base="/admin/media" tabs={[{ key: "all", label: "All", count: counts.a }, { key: "trash", label: "Trash", count: counts.t }]} active={lp.status} extra={keep} />
          <SearchForm base="/admin/media" lp={lp} placeholder="Search media" hidden={keep}>{filters}</SearchForm>
          <form action={bulkMedia}>
            <input type="hidden" name="back" value={qs("/admin/media", { ...keep, status: lp.status, q: lp.q, page: lp.page > 1 ? lp.page : undefined })} />
            <div className="mb-3 flex items-center gap-2"><select name="op" className={field} aria-label="Bulk action" defaultValue=""><option value="" disabled>Bulk actions</option>{bulk.ops.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select><button className="h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">Apply</button></div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {rows.map((r) => (
                <li key={r.id} className="group relative overflow-hidden rounded-[12px] border border-line bg-white">
                  <input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.filename}`} className="absolute top-2 left-2 z-10" />
                  <Link href={`/admin/media/${r.id}`} className="block aspect-square bg-navy-50">
                    {isImage(r.mime) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/media/${r.id}/medium`} alt="" loading="lazy" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center p-2 text-center text-xs break-all">{r.filename}</span>}
                  </Link>
                  <p className="truncate px-2 py-1.5 text-xs text-ink-600" title={r.filename}>{r.title || r.filename}</p>
                </li>
              ))}
            </ul>
            {rows.length === 0 && <p className="py-12 text-center text-sm text-ink-600">No media yet. Add some above.</p>}
          </form>
          <Pager base="/admin/media" lp={lp} total={total} extra={keep} />
        </div>
      )}
    </div>
  );
}
