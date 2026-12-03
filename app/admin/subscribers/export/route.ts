import { requireStaff } from "@/lib/server/auth";
import { toCsv } from "@/lib/server/csv";
import { getDb } from "@/lib/server/db";

export async function GET() {
  await requireStaff("promos");
  const { rows } = await (await getDb()).query<{ email: string; status: string; source: string; created_at: Date }>("select email, status, source, created_at from subscribers order by created_at desc");
  return new Response(toCsv(["email", "status", "source", "joined"], rows.map((r) => [r.email, r.status, r.source, new Date(r.created_at).toISOString()])), { headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="subscribers.csv"' } });
}
