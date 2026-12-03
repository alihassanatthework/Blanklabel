import { DataTable, PageHead, Notice, field } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, one, screenPrefs, type SP } from "@/lib/server/kit";

interface Row { id: number; email: string | null; action: string; entity: string; entity_id: string | null; before: unknown; after: unknown; ip: string | null; at: Date }

export default async function AuditLog({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("security");
  const sp = await searchParams;
  const lp = listParams(sp, { perPage: 50, sorts: ["at"], sort: "at", user, screen: "audit" });
  const entity = one(sp.entity);
  const db = await getDb();
  const where = ["true"]; const params: unknown[] = [];
  if (lp.q) { params.push(likeOf(lp.q)); where.push(`(a.action ilike $${params.length} or a.entity_id ilike $${params.length} or u.email ilike $${params.length})`); }
  if (entity) { params.push(entity); where.push(`a.entity = $${params.length}`); }
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from audit_logs a left join users u on u.id = a.user_id where ${where.join(" and ")}`, params)).rows[0].n;
  const rows = (await db.query<Row>(`select a.id, u.email, a.action, a.entity, a.entity_id, a.before, a.after, a.ip, a.at from audit_logs a left join users u on u.id = a.user_id where ${where.join(" and ")} order by a.id ${lp.dir} limit ${lp.perPage} offset ${lp.offset}`, params)).rows;
  const entities = (await db.query<{ entity: string }>("select distinct entity from audit_logs order by 1")).rows;
  return (
    <div>
      <PageHead title="Activity log" />
      <Notice sp={sp} />
      <DataTable<Row> base="/admin/security/audit" lp={lp} rows={rows} total={total} rowId={(r) => r.id} screen="audit" hidden={screenPrefs(user, "audit").hidden} hiddenParams={{ entity }} searchPlaceholder="Search action, id or user"
        filters={<select name="entity" defaultValue={entity} className={field} aria-label="Entity"><option value="">All entities</option>{entities.map((e) => <option key={e.entity} value={e.entity}>{e.entity}</option>)}</select>}
        cols={[
          { key: "at", label: "When", render: (r) => when(r.at) },
          { key: "who", label: "Who", render: (r) => r.email ?? "system" },
          { key: "action", label: "Action", render: (r) => <code className="text-xs">{r.action}</code> },
          { key: "entity", label: "Entity", render: (r) => `${r.entity}${r.entity_id ? ` #${r.entity_id}` : ""}` },
          { key: "diff", label: "Before → after", render: (r) => (r.before || r.after) ? <details><summary className="cursor-pointer text-navy-700">View</summary><pre className="mt-1 max-w-md overflow-auto rounded bg-navy-50 p-2 text-xs">{JSON.stringify({ before: r.before, after: r.after }, null, 1)}</pre></details> : "–" },
          { key: "ip", label: "IP", render: (r) => r.ip ?? "–" },
        ]}
      />
    </div>
  );
}
