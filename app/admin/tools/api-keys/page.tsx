import { Card, Field, Notice, PageHead, StatusBadge, btn, btnGhost, input } from "@/components/admin/kit";
import { CopyButton } from "@/components/admin/CopyButton";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { one, type SP } from "@/lib/server/kit";
import { createKey, revokeKey } from "../actions";

export default async function ApiKeys({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("security");
  const sp = await searchParams;
  const newKey = one(sp.key);
  const rows = (await (await getDb()).query<{ id: number; description: string; key_prefix: string; permission: string; last_access: Date | null; revoked: boolean; created_at: Date; name: string | null }>("select k.*, u.name from api_keys k left join users u on u.id = k.user_id order by k.created_at desc")).rows;
  return (
    <div><PageHead title="REST API keys" /><Notice sp={sp} />
      {newKey && <Card className="mb-4 border-amber-400"><p className="text-sm font-semibold">Your new key (copy it now):</p><p className="mt-1 break-all font-mono text-sm">{newKey}</p><div className="mt-2"><CopyButton text={newKey} /></div></Card>}
      <p className="mb-4 max-w-3xl text-sm text-ink-600">Send <code>Authorization: Bearer &lt;key&gt;</code>. Endpoints: <code>GET /api/v1/products</code>, <code>GET /api/v1/orders</code>, <code>GET /api/v1/orders/BL-100001</code>, <code>PATCH /api/v1/orders/BL-100001</code> with {`{"status":"shipped"}`} (write keys). 120 requests per minute per IP. Keys are stored hashed.</p>
      <Card title="Create key"><form action={createKey} className="flex flex-wrap items-end gap-3"><Field label="Description"><input name="description" className={input} /></Field><Field label="Permissions"><select name="permission" className={input}><option value="read">Read</option><option value="write">Write</option><option value="read_write">Read / Write</option></select></Field><button className={btn}>Generate</button></form></Card>
      <Card title="Keys" className="mt-5"><table className="w-full text-left text-sm"><thead><tr className="border-b text-ink-600"><th className="py-1">Description</th><th>Key</th><th>Access</th><th>Last used</th><th>Status</th><th /></tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={6} className="py-4 text-ink-600">No keys yet.</td></tr>}{rows.map((k) => <tr key={k.id} className="border-b border-line"><td className="py-2">{k.description}<div className="text-xs text-ink-600">{k.name} · {when(k.created_at)}</div></td><td className="font-mono text-xs">{k.key_prefix}…</td><td>{k.permission.replace("_", "/")}</td><td>{k.last_access ? when(k.last_access) : "never"}</td><td><StatusBadge status={k.revoked ? "disabled" : "active"} /></td><td>{!k.revoked && <form action={revokeKey}><input type="hidden" name="id" value={k.id} /><button className={btnGhost}>Revoke</button></form>}</td></tr>)}</tbody></table></Card>
    </div>
  );
}
