import { Card, Field, PageHead, btn, input } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { one } from "@/lib/server/kit";
import { deleteUsers } from "../actions";

export default async function DeleteUsers({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("users");
  const ids = one((await searchParams).ids).split(",").filter((i) => /^[0-9a-f-]{36}$/.test(i));
  const db = await getDb();
  const doomed = (await db.query<{ id: string; email: string; posts: number }>("select id, email, (select count(*) from posts p where p.author_id = users.id)::int as posts from users where id = any($1::uuid[])", [ids])).rows;
  const others = (await db.query<{ id: string; email: string; name: string }>("select id, email, name from users where id <> all($1::uuid[]) and role not in ('customer','subscriber') and trashed_at is null order by name", [ids])).rows;
  return (
    <div className="max-w-xl">
      <PageHead title="Delete users" />
      <Card>
        <p className="text-sm">You are about to delete:</p>
        <ul className="my-2 list-disc pl-5 text-sm">{doomed.map((d) => <li key={d.id}>{d.email} ({d.posts} posts/pages)</li>)}</ul>
        <form action={deleteUsers} className="space-y-3">
          <input type="hidden" name="ids" value={ids.join(",")} />
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="mode" value="reassign" defaultChecked /> Attribute all content to:</label>
          <Field label="Reassign to"><select name="reassign" className={input}>{others.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.email})</option>)}</select></Field>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="mode" value="trash" /> Move all their content to Trash</label>
          <button className={btn}>Confirm deletion</button>
        </form>
      </Card>
    </div>
  );
}
