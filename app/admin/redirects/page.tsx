import { H1, Panel, Table, btn, btnGhost, field } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { deleteRedirect, saveRedirect } from "../actions";

export default async function Redirects() {
  await requireStaff("content");
  const db = await getDb();
  const { rows } = await db.query<{ from_path: string; to_path: string; code: number; hits: number }>("select * from redirects order by hits desc, from_path");
  return (
    <div>
      <H1>URL redirects</H1>
      <p className="mb-4 max-w-3xl text-sm text-ink-600">
        Old WordPress/WooCommerce URLs → new pages (SEO migration). A path also covers everything beneath it (for example <code>/product-category</code> covers{" "}
        <code>/product-category/labels</code>). Add every old URL that Search Console lists as a 404.
      </p>
      <Table head={["From", "To", "Type", "Hits", ""]}>
        {rows.map((r) => (
          <tr key={r.from_path}>
            <td className="font-mono text-xs">{r.from_path}</td>
            <td className="font-mono text-xs">{r.to_path}</td>
            <td>{r.code}</td>
            <td>{r.hits}</td>
            <td>
              <form action={deleteRedirect}>
                <input type="hidden" name="from" value={r.from_path} />
                <button className={btnGhost}>Delete</button>
              </form>
            </td>
          </tr>
        ))}
      </Table>
      <Panel title="Add a redirect" className="mt-6">
        <form action={saveRedirect} className="flex flex-wrap gap-2">
          <input name="from" placeholder="/old-path" required className={`${field} w-56`} />
          <input name="to" placeholder="/new-path" required className={`${field} w-56`} />
          <select name="code" className={field}>
            <option>301</option>
            <option>302</option>
          </select>
          <button className={btn}>Save</button>
        </form>
      </Panel>
    </div>
  );
}
