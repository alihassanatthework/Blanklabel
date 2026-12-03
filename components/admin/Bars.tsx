import { cents } from "@/components/admin/ui";

export function Bars({ labels, values, money }: { labels: string[]; values: number[]; money?: boolean }) {
  const max = Math.max(1, ...values);
  if (!values.length) return <p className="py-6 text-center text-sm text-ink-600">No data in this period.</p>;
  return (
    <div className="flex h-40 items-end gap-1" role="img" aria-label="Bar chart">
      {values.map((v, i) => <div key={i} className="group relative flex-1 rounded-t bg-navy-700/80 hover:bg-navy-900" style={{ height: `${Math.max(2, (v / max) * 100)}%` }} title={`${labels[i]}: ${money ? cents(v) : v}`} />)}
    </div>
  );
}
