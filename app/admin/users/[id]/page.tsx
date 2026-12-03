import { notFound } from "next/navigation";
import { Card, Notice, PageHead, btnGhost } from "@/components/admin/kit";
import { when } from "@/components/admin/ui";
import { UserForm, type UserFormData } from "@/components/admin/UserForm";
import { allRoles, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { sendReset, updateUser } from "../actions";

export default async function EditUser({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const me = await requireStaff("users");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await getDb();
  const { rows } = await db.query<UserFormData & { id: string; created_at: Date; last_login_at: Date | null }>("select * from users where id = $1 and trashed_at is null", [id]);
  const u = rows[0];
  if (!u) notFound();
  const roles = [...(await allRoles()).entries()].map(([slug, r]) => ({ slug, label: r.label }));
  const orders = (await db.query<{ n: number; spent: number }>("select count(*)::int as n, coalesce(sum(total_cents - refunded_cents),0)::int as spent from orders where user_id = $1 and payment_status in ('paid','partially_refunded')", [id])).rows[0];
  return (
    <div className="max-w-3xl">
      <PageHead title={`Edit user: ${u.display_name || u.email}`} add={{ href: "/admin/users/new" }} />
      <Notice sp={await searchParams} />
      <p className="mb-4 text-sm text-ink-600">Registered {when(u.created_at)} · Last login {u.last_login_at ? when(u.last_login_at) : "never"} · {orders.n} orders (${(orders.spent / 100).toFixed(2)})</p>
      <UserForm mode="edit" u={u} roles={roles} action={updateUser} self={id === me.id} />
      <Card title="Password reset" className="mt-5">
        <form action={sendReset}><input type="hidden" name="id" value={id} /><button className={btnGhost}>Send password reset email</button></form>
      </Card>
    </div>
  );
}
