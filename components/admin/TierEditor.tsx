"use client";

import { useState } from "react";

export interface TierRow { label: string; qty: number; price: number; off?: boolean }
const f = "h-9 rounded-[8px] border border-line px-2 text-sm focus:border-navy-700 focus:outline-none";
const ghost = "h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

/** Product options ("variations"): label, quantity in base units, regular price for the option, enabled flag, with bulk tools. */
export function TierEditor({ rows: initial, unit }: { rows: TierRow[]; unit: string }) {
  const [rows, setRows] = useState<TierRow[]>(initial.length ? initial : [{ label: `1 ${unit}`, qty: 1, price: 0 }]);
  const [pct, setPct] = useState(10);
  const [setTo, setSetTo] = useState("");
  const upd = (i: number, p: Partial<TierRow>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const round = (n: number) => Math.round(n * 100) / 100;
  return (
    <div className="text-sm">
      <input type="hidden" name="tier_count" value={rows.length} />
      <div className="mb-3 flex flex-wrap items-end gap-2 rounded-[10px] border border-line bg-bg p-3">
        <span className="font-semibold text-navy-900">Bulk actions</span>
        <label className="flex items-center gap-1">±%<input type="number" value={pct} onChange={(e) => setPct(Number(e.target.value))} className={`${f} w-20`} /></label>
        <button type="button" className={ghost} onClick={() => setRows((r) => r.map((x) => ({ ...x, price: round(x.price * (1 + pct / 100)) })))}>Increase prices by %</button>
        <button type="button" className={ghost} onClick={() => setRows((r) => r.map((x) => ({ ...x, price: round(x.price * (1 - pct / 100)) })))}>Decrease prices by %</button>
        <label className="flex items-center gap-1">Set all to $<input value={setTo} onChange={(e) => setSetTo(e.target.value)} className={`${f} w-24`} /></label>
        <button type="button" className={ghost} onClick={() => Number(setTo) > 0 && setRows((r) => r.map((x) => ({ ...x, price: Number(setTo) })))}>Apply</button>
        <button type="button" className={ghost} onClick={() => setRows((r) => r.map((x) => ({ ...x, off: false })))}>Enable all</button>
        <button type="button" className={ghost} onClick={() => setRows((r) => r.map((x, i) => ({ ...x, off: i === 0 ? false : !x.off })))}>Toggle enabled</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-left text-xs text-ink-600"><tr><th className="px-1 pb-1">Enabled</th><th className="px-1 pb-1">Label</th><th className="px-1 pb-1">Quantity ({unit}s)</th><th className="px-1 pb-1">Regular price ($)</th><th className="px-1 pb-1">Per {unit}</th><th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="px-1 py-1"><input type="checkbox" name={`t${i}_on`} checked={!r.off} onChange={(e) => upd(i, { off: !e.target.checked })} aria-label="Enabled" /></td>
                <td className="px-1 py-1"><input name={`t${i}_label`} value={r.label} onChange={(e) => upd(i, { label: e.target.value })} className={`${f} w-48`} required /></td>
                <td className="px-1 py-1"><input name={`t${i}_qty`} type="number" min={1} value={r.qty} onChange={(e) => upd(i, { qty: Number(e.target.value) })} className={`${f} w-28`} required /></td>
                <td className="px-1 py-1"><input name={`t${i}_price`} type="number" min={0.01} step="0.01" value={r.price} onChange={(e) => upd(i, { price: Number(e.target.value) })} className={`${f} w-32`} required /></td>
                <td className="px-1 py-1 text-ink-600">${r.qty ? (r.price / r.qty).toFixed(4) : "–"}</td>
                <td className="px-1 py-1"><button type="button" className="text-danger hover:underline disabled:opacity-30" disabled={rows.length === 1} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className={`${ghost} mt-2`} onClick={() => setRows((r) => [...r, { label: "", qty: (r.at(-1)?.qty ?? 1) * 2, price: 0 }])}>Add option</button>
      <p className="mt-2 text-xs text-ink-600">Each option is one way to buy this product (for example “500 Sheets”). Disabled options are hidden from the storefront.</p>
    </div>
  );
}
