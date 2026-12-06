import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { btn, btnGhost, field } from "./ui";
import type { ListParams, SP } from "@/lib/server/kit";
import { saveScreenOptions } from "@/app/admin/screen-actions";

export { btn, btnGhost, field };
export { Confirm } from "./Confirm";

/** Dismissible flash banner. Reads ?notice= & ?nt= (set by flash()). */
export function Notice({ sp }: { sp: SP }) {
  const msg = typeof sp.notice === "string" ? sp.notice : "";
  if (!msg) return null;
  const t = typeof sp.nt === "string" ? sp.nt : "ok";
  const tone = t === "error" ? "border-danger/40 bg-danger/10 text-danger" : t === "warn" ? "border-amber-400/50 bg-amber-50 text-amber-900" : t === "info" ? "border-navy-700/30 bg-navy-50 text-navy-900" : "border-teal-600/40 bg-teal-600/10 text-teal-700";
  return (
    <div role="status" className={cn("mb-4 rounded-[10px] border px-4 py-2.5 text-sm font-medium", tone)}>
      {msg}
    </div>
  );
}

export function PageHead({ title, add, children }: { title: string; add?: { href: string; label?: string }; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <h1 className="text-h2">{title}</h1>
      {add && (
        <Link href={add.href} className={cn(btnGhost, "inline-flex items-center")}>
          {add.label ?? "Add new"}
        </Link>
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "green" | "amber" | "red" | "blue" }) {
  const t = { gray: "bg-navy-50 text-navy-900", green: "bg-teal-600/15 text-teal-700", amber: "bg-amber-100 text-amber-900", red: "bg-danger/10 text-danger", blue: "bg-navy-700/10 text-navy-700" }[tone];
  return <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", t)}>{children}</span>;
}

export const STATUS_TONE: Record<string, "gray" | "green" | "amber" | "red" | "blue"> = {
  published: "green", approved: "green", paid: "green", delivered: "green", completed: "green", active: "green", subscribed: "green",
  draft: "gray", pending: "amber", pending_payment: "amber", on_hold: "amber", scheduled: "blue", private: "blue", processing: "blue", shipped: "blue", new: "blue",
  trash: "red", spam: "red", cancelled: "red", failed: "red", refunded: "red", needs_review: "red", archived: "gray",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] ?? "gray"}>{status.replace(/_/g, " ")}</Badge>;

export function qs(base: string, sp: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (v !== undefined && v !== "" && v !== "all") p.set(k, String(v));
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

export interface Tab {
  key: string;
  label: string;
  count?: number;
}
export function StatusTabs({ base, tabs, active, extra }: { base: string; tabs: Tab[]; active: string; extra?: Record<string, string | undefined> }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-1 gap-y-1 text-sm">
      {tabs.map((t, i) => (
        <li key={t.key} className="flex items-center">
          {i > 0 && <span className="mr-1 text-line">|</span>}
          <Link href={qs(base, { ...extra, status: t.key })} className={cn("rounded px-1.5 py-0.5", active === t.key ? "font-bold text-navy-900" : "text-navy-700 hover:underline")}>
            {t.label}
            {t.count !== undefined && <span className="ml-1 text-ink-600">({t.count})</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SearchForm({ base, lp, placeholder = "Search", children, hidden }: { base: string; lp: ListParams; placeholder?: string; children?: ReactNode; hidden?: Record<string, string | undefined> }) {
  return (
    <form action={base} method="get" className="mb-3 flex flex-wrap items-center gap-2">
      {lp.status !== "all" && <input type="hidden" name="status" value={lp.status} />}
      {Object.entries(hidden ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      {children}
      <input type="search" name="q" defaultValue={lp.q} placeholder={placeholder} className={cn(field, "w-56")} aria-label={placeholder} />
      <button className={btnGhost}>Search</button>
    </form>
  );
}

export function Pager({ base, lp, total, extra }: { base: string; lp: ListParams; total: number; extra?: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / lp.perPage));
  const link = (p: number) => qs(base, { ...extra, status: lp.status, q: lp.q, sort: lp.sort, dir: lp.dir, per: lp.perPage === 20 ? undefined : lp.perPage, page: p > 1 ? p : undefined });
  const nums = Array.from(new Set([1, 2, lp.page - 1, lp.page, lp.page + 1, pages - 1, pages])).filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-600">
      <span>{total} item{total === 1 ? "" : "s"}</span>
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-1">
          {lp.page > 1 && <Link href={link(lp.page - 1)} className={btnGhost + " inline-flex items-center"}>‹</Link>}
          {nums.map((n, i) => (
            <span key={n} className="flex items-center gap-1">
              {i > 0 && n - nums[i - 1] > 1 && <span>…</span>}
              <Link href={link(n)} aria-current={n === lp.page ? "page" : undefined} className={cn("inline-flex h-9 min-w-9 items-center justify-center rounded-[8px] border px-2 font-semibold", n === lp.page ? "border-navy-700 bg-navy-700 text-white" : "border-line text-navy-900 hover:bg-navy-50")}>
                {n}
              </Link>
            </span>
          ))}
          {lp.page < pages && <Link href={link(lp.page + 1)} className={btnGhost + " inline-flex items-center"}>›</Link>}
        </nav>
      )}
    </div>
  );
}

export interface Col<T> {
  key: string;
  label: string;
  sort?: string;
  render: (r: T) => ReactNode;
  className?: string;
  /** Always shown (cannot be hidden in Screen Options). */
  fixed?: boolean;
}

export function ScreenOptions({ screen, cols, hidden, perPage, back }: { screen: string; cols: { key: string; label: string; fixed?: boolean }[]; hidden: string[]; perPage: number; back: string }) {
  return (
    <details className="relative">
      <summary className={cn(btnGhost, "inline-flex cursor-pointer items-center list-none")}>Screen options</summary>
      <form action={saveScreenOptions} className="absolute right-0 z-20 mt-1 w-64 space-y-3 rounded-[12px] border border-line bg-white p-4 text-sm shadow-lg">
        <input type="hidden" name="screen" value={screen} />
        <input type="hidden" name="back" value={back} />
        <fieldset>
          <legend className="mb-1 font-semibold text-navy-900">Columns</legend>
          {cols.filter((c) => !c.fixed).map((c) => (
            <label key={c.key} className="flex items-center gap-2 py-0.5">
              <input type="hidden" name="hideable" value={c.key} />
              <input type="checkbox" name="show" value={c.key} defaultChecked={!hidden.includes(c.key)} /> {c.label}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center justify-between gap-2 font-semibold text-navy-900">
          Items per page
          <input type="number" name="perPage" min={5} max={200} defaultValue={perPage} className={cn(field, "w-20")} />
        </label>
        <button className={btn}>Apply</button>
      </form>
    </details>
  );
}

/**
 * WordPress-style list table: status tabs, search, sortable columns, row checkboxes + bulk actions, hover row actions, pagination.
 * Server component: filtering is URL-driven, bulk actions post to a server action.
 */
export function DataTable<T>({
  base, lp, tabs, cols, rows, total, rowId, bulk, searchPlaceholder, filters, screen, hidden = [], hiddenParams, empty = "Nothing found.", header, formFields,
}: {
  base: string;
  lp: ListParams;
  tabs?: Tab[];
  cols: Col<T>[];
  rows: T[];
  total: number;
  rowId: (r: T) => string | number;
  bulk?: { action: (fd: FormData) => Promise<void>; ops: { value: string; label: string }[]; arg?: { placeholder: string; list?: { value: string; label: string }[] } };
  searchPlaceholder?: string;
  filters?: ReactNode;
  screen?: string;
  hidden?: string[];
  hiddenParams?: Record<string, string | undefined>;
  empty?: string;
  header?: ReactNode;
  /** Extra hidden inputs posted with the bulk-action form. */
  formFields?: Record<string, string>;
}) {
  const visible = cols.filter((c) => c.fixed || !hidden.includes(c.key));
  const here = qs(base, { ...hiddenParams, status: lp.status, q: lp.q, sort: lp.sort, dir: lp.dir, page: lp.page > 1 ? lp.page : undefined });
  const fid = `bulk-${screen ?? base.replace(/\W+/g, "-")}`;
  const sortLink = (s: string) => qs(base, { ...hiddenParams, status: lp.status, q: lp.q, sort: s, dir: lp.sort === s && lp.dir === "asc" ? "desc" : "asc" });
  return (
    <div>
      {tabs && <StatusTabs base={base} tabs={tabs} active={lp.status} extra={hiddenParams} />}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <SearchForm base={base} lp={lp} placeholder={searchPlaceholder} hidden={hiddenParams}>
          {filters}
        </SearchForm>
        {screen && <ScreenOptions screen={screen} cols={cols} hidden={hidden} perPage={lp.perPage} back={here} />}
      </div>
      {header}
      {/* The bulk form is an empty element that its controls point to (form attribute), so row actions can be forms of their own
          (forms cannot be nested in HTML). */}
      <form id={fid} action={bulk?.action}>
        <input type="hidden" name="back" value={here} />
        {Object.entries(formFields ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      </form>
      <div>
        {bulk && (
          <div className="mb-2 flex items-center gap-2">
            <select name="op" form={fid} className={field} aria-label="Bulk action" defaultValue="">
              <option value="" disabled>Bulk actions</option>
              {bulk.ops.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {bulk.arg && <input name="arg" form={fid} list="bulk-arg-list" placeholder={bulk.arg.placeholder} className={cn(field, "w-52")} aria-label={bulk.arg.placeholder} />}
            {bulk.arg?.list && <datalist id="bulk-arg-list">{bulk.arg.list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</datalist>}
            <button form={fid} className={btnGhost}>Apply</button>
          </div>
        )}
        <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy-50 text-navy-900">
              <tr>
                {bulk && <th className="w-8 px-3 py-2"><span className="sr-only">Select</span></th>}
                {visible.map((c) => (
                  <th key={c.key} className="px-3 py-2 font-semibold whitespace-nowrap">
                    {c.sort ? (
                      <Link href={sortLink(c.sort)} className="hover:underline">
                        {c.label}
                        {lp.sort === c.sort ? (lp.dir === "asc" ? " ▲" : " ▼") : ""}
                      </Link>
                    ) : c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top">
              {rows.length === 0 && (
                <tr><td colSpan={visible.length + (bulk ? 1 : 0)} className="py-10 text-center text-ink-600">{empty}</td></tr>
              )}
              {rows.map((r) => (
                <tr key={rowId(r)} className="group hover:bg-navy-50/40">
                  {bulk && <td><input type="checkbox" name="ids" form={fid} value={rowId(r)} aria-label="Select row" /></td>}
                  {visible.map((c) => <td key={c.key} className={c.className}>{c.render(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Pager base={base} lp={lp} total={total} extra={hiddenParams} />
    </div>
  );
}

/** Row hover actions: Edit | Quick edit | Trash ... (links or small forms). */
export function RowActions({ children }: { children: ReactNode }) {
  return <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-700 opacity-70 group-hover:opacity-100 [&_a:hover]:underline [&_button:hover]:underline [&_button]:text-navy-700 [&_summary]:cursor-pointer [&_summary:hover]:underline">{children}</div>;
}
export function QuickEdit({ children }: { children: ReactNode }) {
  return (
    <details className="w-full">
      <summary>Quick edit</summary>
      <div className="mt-2 w-full rounded-[10px] border border-line bg-bg p-3 text-sm text-ink-900">{children}</div>
    </details>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn("block text-sm", className)}>
      <span className="mb-1 block font-semibold text-navy-900">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-600">{hint}</span>}
    </label>
  );
}
export const input = cn(field, "w-full");
export const textarea = "w-full rounded-[8px] border border-line px-2 py-1.5 text-sm focus:border-navy-700 focus:outline-none";

export function Card({ title, children, className, right }: { title?: string; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={cn("rounded-[14px] border border-line bg-white p-5", className)}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-h4">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
