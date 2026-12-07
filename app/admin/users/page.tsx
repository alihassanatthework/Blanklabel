import { ADDONS } from "@/lib/admin/addons";
import Link from "next/link";
import { Badge, DataTable, Notice, PageHead, RowActions, qs } from "@/components/admin/kit";
import { allRoles, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, screenPrefs, type SP } from "@/lib/server/kit";
import { when } from "@/components/admin/ui";
import { bulkUsers } from "./actions";

interface Row { id: string; email: string; name: string; username: string | null; display_name: string; role: string; last_login_at: Date | null; created_at: Date; posts: number; orders: number }

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("users");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["name", "email", "role", "last", "created"], sort: "created", user, screen: "users" });
  const roles = await allRoles();
  const db = await getDb();
  const counts = (await db.query<{ role: string; n: number }>("select role, count(*)::int as n from users where trashed_at is null group by role")).rows;
  const total = counts.reduce((s, c) => s + c.n, 0);
  const where = ["u.trashed_at is null"];
  const params: unknown[] = [];
  if (lp.status !== "all") { params.push(lp.status); where.push(`u.role = $${params.length}`); }
  if (lp.q) { params.push(likeOf(lp.q)); where.push(`(u.email ilike $${params.length} or u.name ilike $${params.length} or u.username ilike $${params.length})`); }
  const order = { name: "u.name", email: "u.email", role: "u.role", last: "u.last_login_at", created: "u.created_at" }[lp.sort];
  const n = (await db.query<{ n: number }>(`select count(*)::int as n from users u where ${where.join(" and ")}`, params)).rows[0].n;
  const rows = (await db.query<Row>(
    `select u.id, u.email, u.name, u.username, u.display_name, u.role, u.last_login_at, u.created_at,
            (select count(*) from posts p where p.author_id = u.id and p.status <> 'trash')::int as posts,
            (select count(*) from orders o where o.user_id = u.id)::int as orders
       from users u where ${where.join(" and ")} order by ${order} ${lp.dir} nulls last limit ${lp.perPage} offset ${lp.offset}`, params)).rows;

  const prefs = screenPrefs(user, "users");
  return (
    <div>
      <PageHead title="Users" add={{ href: "/admin/users/new" }} />
      <Notice sp={sp} />
      <DataTable<Row>
        base="/admin/users" lp={lp} rows={rows} total={n} rowId={(r) => r.id} screen="users" hidden={prefs.hidden}
        tabs={[{ key: "all", label: "All", count: total }, ...counts.map((c) => ({ key: c.role, label: roles.get(c.role)?.label ?? c.role, count: c.n }))]}
        searchPlaceholder="Search users"
        bulk={{ action: bulkUsers, ops: [...[...roles.entries()].map(([slug, r]) => ({ value: `role:${slug}`, label: `Change role to ${r.label}` })), { value: "reset", label: "Send password reset" }, { value: "delete", label: "Delete…" }] }}
        cols={[
          { key: "name", label: "Name", sort: "name", fixed: true, render: (r) => (
            <div><Link href={`/admin/users/${r.id}`} className="font-semibold text-navy-900 hover:underline">{r.display_name || r.name}</Link>
              {r.username && <div className="text-xs text-ink-600">@{r.username}</div>}
              <RowActions><Link href={`/admin/users/${r.id}`}>Edit</Link></RowActions></div>
          ) },
          { key: "email", label: "Email", sort: "email", render: (r) => <a href={`mailto:${r.email}`} className="text-navy-700 hover:underline">{r.email}</a> },
          { key: "role", label: "Role", sort: "role", render: (r) => <Badge tone={r.role === "admin" ? "blue" : "gray"}>{roles.get(r.role)?.label ?? r.role}</Badge> },
          ...(ADDONS.blog ? [{ key: "posts", label: "Posts", render: (r: (typeof rows)[number]) => (r.posts ? <Link className="text-navy-700 hover:underline" href={qs("/admin/posts", { author: r.id })}>{r.posts}</Link> : "0") }] : []),
          { key: "last", label: "Last login", sort: "last", render: (r) => (r.last_login_at ? when(r.last_login_at) : "Never") },
          { key: "created", label: "Registered", sort: "created", render: (r) => when(r.created_at) },
        ]}
      />
    </div>
  );
}
