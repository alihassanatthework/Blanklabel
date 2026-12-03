import { Card, Field, Notice, PageHead, btn, btnGhost, input } from "@/components/admin/kit";
import { BUILTIN_ROLES, CAPABILITIES, allRoles, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { deleteRole, saveRole } from "../users/actions";

const GROUPS: Record<string, string[]> = {
  "Shop": ["products", "orders", "refunds", "inventory", "customers", "promos", "reviews", "reports", "messages"],
  "Content": ["posts", "pages", "publish_posts", "edit_others_posts", "comments", "media", "content", "seo", "forms"],
  "Site": ["dashboard", "appearance", "settings", "users", "roles", "tools", "security"],
};

function CapGrid({ role, caps, locked }: { role: string; caps: string[]; locked?: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {Object.entries(GROUPS).map(([g, list]) => (
        <fieldset key={g}>
          <legend className="mb-1 text-sm font-semibold text-navy-900">{g}</legend>
          {list.map((c) => (
            <label key={c} className="flex items-start gap-2 py-0.5 text-sm" title={CAPABILITIES[c]}>
              <input type="checkbox" name="caps" value={c} defaultChecked={caps.includes(c)} disabled={locked} form={`role-${role}`} className="mt-1" />
              <span>{c}<span className="block text-xs text-ink-600">{CAPABILITIES[c]}</span></span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

export default async function RolesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("roles");
  const sp = await searchParams;
  const roles = await allRoles();
  const db = await getDb();
  const counts = Object.fromEntries((await db.query<{ role: string; n: number }>("select role, count(*)::int as n from users where trashed_at is null group by role")).rows.map((r) => [r.role, r.n]));
  const custom = new Set((await db.query<{ slug: string }>("select slug from roles")).rows.map((r) => r.slug));
  return (
    <div className="max-w-5xl space-y-5">
      <PageHead title="Roles and capabilities" />
      <Notice sp={sp} />
      {[...roles.entries()].map(([slug, r]) => (
        <Card key={slug} title={`${r.label} (${counts[slug] ?? 0} users)`} right={<span className="text-xs text-ink-600">{slug}{BUILTIN_ROLES[slug] ? " · built-in" : " · custom"}</span>}>
          <form id={`role-${slug}`} action={saveRole} className="mb-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="slug" value={slug} />
            <Field label="Role name"><input name="label" defaultValue={r.label} className={input} disabled={slug === "admin"} /></Field>
            {slug !== "admin" && <button className={btn}>Save capabilities</button>}
          </form>
          <CapGrid role={slug} caps={r.caps} locked={slug === "admin"} />
          {slug === "admin" && <p className="mt-2 text-xs text-ink-600">Administrators always have every capability.</p>}
          {slug !== "admin" && (custom.has(slug) || !BUILTIN_ROLES[slug]) && (
            <form action={deleteRole} className="mt-3"><input type="hidden" name="slug" value={slug} /><button className={btnGhost}>{BUILTIN_ROLES[slug] ? "Reset to defaults" : "Delete role"}</button></form>
          )}
        </Card>
      ))}
      <Card title="Add a custom role">
        <form action={saveRole} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><input name="label" required className={input} placeholder="Support agent" /></Field>
            <Field label="Slug"><input name="slug" required className={input} placeholder="support_agent" pattern="[a-z0-9_-]+" /></Field>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(GROUPS).map(([g, list]) => (
              <fieldset key={g}><legend className="mb-1 text-sm font-semibold text-navy-900">{g}</legend>
                {list.map((c) => <label key={c} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" name="caps" value={c} /> {c}</label>)}</fieldset>
            ))}
          </div>
          <button className={btn}>Create role</button>
        </form>
      </Card>
    </div>
  );
}
