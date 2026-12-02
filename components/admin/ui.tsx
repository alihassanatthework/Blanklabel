import { cn, money } from "@/lib/utils";

export const cents = (c: number) => money(c / 100);
export const when = (d: string | Date) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function H1({ children }: { children: React.ReactNode }) {
  return <h1 className="text-h2 mb-5">{children}</h1>;
}
export function Panel({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[14px] border border-line bg-white p-5", className)}>
      {title && <h2 className="text-h4 mb-3">{title}</h2>}
      {children}
    </section>
  );
}
export function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "warn" }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <p className="text-sm text-ink-600">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums text-navy-900", tone === "warn" && "text-danger")}>{value}</p>
    </div>
  );
}
export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-navy-50 text-navy-900">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-3 [&_td]:py-2 [&_td]:align-top">{children}</tbody>
      </table>
    </div>
  );
}
export const field = "h-9 rounded-[8px] border border-line px-2 text-sm focus:border-navy-700 focus:outline-none";
export const btn = "h-9 rounded-[8px] bg-navy-700 px-3 text-sm font-semibold text-white hover:bg-navy-900";
export const btnGhost = "h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";
