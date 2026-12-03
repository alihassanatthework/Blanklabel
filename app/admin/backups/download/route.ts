import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";

export async function GET(req: Request) {
  const user = await requireStaff("security");
  const id = Number(new URL(req.url).searchParams.get("id"));
  const r = (await (await getDb()).query<{ data: Buffer | Uint8Array; created_at: Date }>("select data, created_at from backups where id = $1", [id])).rows[0];
  if (!r) return new Response("Not found", { status: 404 });
  await audit(user.id, "backup.download", "backup", String(id));
  return new Response(Buffer.from(r.data), { headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="blanklabels-backup-${id}.json.gz"` } });
}
