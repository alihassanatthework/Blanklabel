import Link from "next/link";
import { Badge, DataTable, Field, Notice, PageHead, RowActions, btn, input } from "@/components/admin/kit";
import { cents, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { likeOf, listParams, screenPrefs, type SP } from "@/lib/server/kit";
import { bulkCoupons, generateCoupons } from "./actions";

interface Row { code: string; type: string; value: number; description: string; used: number; usage_limit: number | null; ends_at: Date | null; starts_at: Date | null; active: boolean; trashed_at: Date | null; created_at: Date }
const amount = (r: Row) => (r.type === "percent" ? `${r.value}%` : r.type === "free_shipping" ? "Free shipping" : `${cents(r.value)}${r.type === "fixed_product" ? " / item" : ""}`);

export default async function Coupons({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("promos");
  const sp = await searchParams;
  const lp = listParams(sp, { sorts: ["code", "type", "used", "ends", "created"], sort: "created", user, screen: "coupons" });
  const db = await getDb();
  const c = (await db.query<{ a: number; act: number; exp: number; sched: number; off: number; trash: number }>(`select count(*) filter (where trashed_at is null)::int a,
    count(*) filter (where trashed_at is null and active and (ends_at is null or ends_at > now()) and (starts_at is null or starts_at <= now()))::int act,
    count(*) filter (where trashed_at is null and ends_at < now())::int exp, count(*) filter (where trashed_at is null and starts_at > now())::int sched,
    count(*) filter (where trashed_at is null and not active)::int off, count(*) filter (where trashed_at is not null)::int trash from promo_codes`)).rows[0];
  const where = [lp.status === "trash" ? "trashed_at is not null" : "trashed_at is null"];
  const p: unknown[] = [];
  if (lp.status === "active") where.push("active and (ends_at is null or ends_at > now()) and (starts_at is null or starts_at <= now())");
  if (lp.status === "expired") where.push("ends_at < now()");
  if (lp.status === "scheduled") where.push("starts_at > now()");
  if (lp.status === "inactive") where.push("not active");
  if (lp.q) { p.push(likeOf(lp.q)); where.push(`(code ilike $1 or description ilike $1)`); }
  const w = where.join(" and ");
  const order = { code: "code", type: "type", used: "used", ends: "ends_at", created: "created_at" }[lp.sort];
  const n = (await db.query<{ n: number }>(`select count(*)::int n from promo_codes where ${w}`, p)).rows[0].n;
  const rows = (await db.query<Row>(`select code, type, value, description, used, usage_limit, ends_at, starts_at, active, trashed_at, created_at from promo_codes where ${w} order by ${order} ${lp.dir} nulls last limit ${lp.perPage} offset ${lp.offset}`, p)).rows;
  const trash = lp.status === "trash";
  return (
    <div>
      <PageHead title="Coupons" add={{ href: "/admin/coupons/new" }} />
      <Notice sp={sp} />
      <DataTable<Row> base="/admin/coupons" lp={lp} rows={rows} total={n} rowId={(r) => r.code} screen="coupons" hidden={screenPrefs(user, "coupons").hidden} searchPlaceholder="Search coupons"
        tabs={[{ key: "all", label: "All", count: c.a }, { key: "active", label: "Active", count: c.act }, { key: "scheduled", label: "Scheduled", count: c.sched }, { key: "expired", label: "Expired", count: c.exp }, { key: "inactive", label: "Disabled", count: c.off }, ...(c.trash ? [{ key: "trash", label: "Trash", count: c.trash }] : [])]}
        bulk={{ action: bulkCoupons, ops: trash ? [{ value: "restore", label: "Restore" }, { value: "delete", label: "Delete permanently" }] : [{ value: "enable", label: "Enable" }, { value: "disable", label: "Disable" }, { value: "reset", label: "Reset usage" }, { value: "trash", label: "Move to Trash" }] }}
        cols={[
          { key: "code", label: "Code", sort: "code", fixed: true, render: (r) => <div><Link href={`/admin/coupons/${r.code}`} className="font-mono font-semibold text-navy-900 hover:underline">{r.code}</Link>{r.description && <div className="text-xs text-ink-600">{r.description}</div>}<RowActions><Link href={`/admin/coupons/${r.code}`}>Edit</Link></RowActions></div> },
          { key: "type", label: "Discount", sort: "type", render: (r) => <>{amount(r)} <span className="text-xs text-ink-600">{r.type.replace("_", " ")}</span></> },
          { key: "usage", label: "Usage / limit", sort: "used", render: (r) => `${r.used} / ${r.usage_limit ?? "∞"}` },
          { key: "state", label: "Status", render: (r) => (!r.active ? <Badge>Disabled</Badge> : r.ends_at && new Date(r.ends_at) < new Date() ? <Badge tone="red">Expired</Badge> : r.starts_at && new Date(r.starts_at) > new Date() ? <Badge tone="blue">Scheduled</Badge> : <Badge tone="green">Active</Badge>) },
          { key: "ends", label: "Expires", sort: "ends", render: (r) => (r.ends_at ? when(r.ends_at) : "Never") },
        ]} />
      <form action={generateCoupons} className="mt-6 flex flex-wrap items-end gap-3 rounded-[14px] border border-line bg-white p-4">
        <h2 className="w-full text-h4">Bulk-generate single-use codes</h2>
        <Field label="Template coupon code" hint="Rules are copied from it"><input name="template" className={input} required /></Field>
        <Field label="Prefix"><input name="prefix" className={input} placeholder="THANKS-" /></Field>
        <Field label="How many"><input name="count" type="number" min={1} max={500} defaultValue={10} className={input} /></Field>
        <button className={btn}>Generate</button>
      </form>
    </div>
  );
}
