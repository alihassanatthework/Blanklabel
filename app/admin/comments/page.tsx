import Link from "next/link";
import { DataTable, Field, Notice, PageHead, QuickEdit, RowActions, StatusBadge, btn, input, textarea } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, screenPrefs, type SP } from "@/lib/server/kit";
import { bulkComments, editComment, replyComment } from "./actions";

interface Row { id: number; author: string; email: string; content: string; status: string; ip: string | null; created_at: Date; post_id: number; post_title: string; post_type: string; parent_id: number | null }
export default async function Comments({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("comments");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["date", "author"], sort: "date", user, screen: "comments" });
  const db = await getDb();
  const cnt = Object.fromEntries((await db.query<{ status: string; n: number }>("select status, count(*)::int n from comments group by 1")).rows.map((r) => [r.status, r.n]));
  const where = [lp.status === "all" ? "c.status in ('pending','approved')" : "c.status = $1"]; const p: unknown[] = lp.status === "all" ? [] : [lp.status];
  if (lp.q) { p.push(likeOf(lp.q)); where.push(`(c.content ilike $${p.length} or c.author ilike $${p.length} or c.email ilike $${p.length})`); }
  const w = where.join(" and ");
  const n = (await db.query<{ n: number }>(`select count(*)::int n from comments c where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select c.id, c.author, c.email, c.content, c.status, c.ip, c.created_at, c.post_id, c.parent_id, p.title as post_title, p.type as post_type from comments c join posts p on p.id = c.post_id where ${w} order by ${lp.sort === "author" ? "c.author" : "c.created_at"} ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  const here = `/admin/comments?status=${lp.status}`;
  const bulk = lp.status === "trash" || lp.status === "spam" ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }] : [{ value: "approve", label: "Approve" }, { value: "unapprove", label: "Unapprove" }, { value: "spam", label: "Mark as spam" }, { value: "trash", label: "Move to Trash" }];
  return (
    <div>
      <PageHead title="Comments" />
      <Notice sp={sp} />
      <DataTable<Row> base="/admin/comments" lp={lp} rows={rows} total={n} rowId={(r) => r.id} screen="comments" hidden={screenPrefs(user, "comments").hidden} searchPlaceholder="Search comments"
        tabs={[{ key: "all", label: "All", count: (cnt.pending ?? 0) + (cnt.approved ?? 0) }, { key: "pending", label: "Pending", count: cnt.pending ?? 0 }, { key: "approved", label: "Approved", count: cnt.approved ?? 0 }, { key: "spam", label: "Spam", count: cnt.spam ?? 0 }, { key: "trash", label: "Trash", count: cnt.trash ?? 0 }]}
        bulk={{ action: bulkComments, ops: bulk }}
        cols={[
          { key: "author", label: "Author", sort: "author", fixed: true, render: (r) => <div><b>{r.author}</b><div className="text-xs text-ink-600">{r.email}{r.ip ? ` · ${r.ip}` : ""}</div></div> },
          { key: "comment", label: "Comment", render: (r) => (
            <div><p className="whitespace-pre-line">{r.content}</p><div className="mt-1"><StatusBadge status={r.status} />{r.parent_id && <span className="ml-1 text-xs text-ink-600">reply</span>}</div>
              <RowActions>
                <QuickEdit><form action={editComment} className="space-y-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={here} /><input name="author" defaultValue={r.author} className={input} /><textarea name="content" rows={3} defaultValue={r.content} className={textarea} /><button className={btn}>Save</button></form></QuickEdit>
                <QuickEdit><form action={replyComment} className="space-y-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={here} /><Field label="Reply"><textarea name="content" rows={3} className={textarea} /></Field><button className={btn}>Reply</button></form></QuickEdit>
              </RowActions></div>) },
          { key: "post", label: "In response to", render: (r) => <Link className="text-navy-700 hover:underline" href={`/admin/${r.post_type === "page" ? "pages" : "posts"}/${r.post_id}`}>{r.post_title}</Link> },
          { key: "date", label: "Submitted", sort: "date", render: (r) => when(r.created_at) },
        ]} />
    </div>
  );
}
