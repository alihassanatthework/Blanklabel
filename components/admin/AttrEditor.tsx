"use client";

import { useState } from "react";

export interface AttrRow { name: string; values: string; visible: boolean; variation: boolean }
const f = "h-9 rounded-[8px] border border-line px-2 text-sm focus:border-navy-700 focus:outline-none";

/** Custom and global product attributes. Values are separated by "|". */
export function AttrEditor({ rows: initial, globals }: { rows: AttrRow[]; globals: { name: string; values: string[] }[] }) {
  const [rows, setRows] = useState<AttrRow[]>(initial);
  const upd = (i: number, p: Partial<AttrRow>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="text-sm">
      <datalist id="attr-names">{globals.map((g) => <option key={g.name} value={g.name} />)}</datalist>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={i} className="rounded-[10px] border border-line p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label>Name<input name="attr_name" list="attr-names" value={r.name} onChange={(e) => { const g = globals.find((x) => x.name === e.target.value); upd(i, { name: e.target.value, ...(g && !r.values ? { values: g.values.join(" | ") } : {}) }); }} className={`${f} mt-1 block w-48`} /></label>
              <label className="min-w-60 flex-1">Value(s), separated by |<input name="attr_values" value={r.values} onChange={(e) => upd(i, { values: e.target.value })} className={`${f} mt-1 block w-full`} /></label>
              <label className="flex items-center gap-1"><input type="checkbox" name="attr_visible" value={i} checked={r.visible} onChange={(e) => upd(i, { visible: e.target.checked })} /> Visible on product page</label>
              <label className="flex items-center gap-1"><input type="checkbox" name="attr_variation" value={i} checked={r.variation} onChange={(e) => upd(i, { variation: e.target.checked })} /> Used for variations</label>
              <button type="button" className="text-danger hover:underline" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="mt-3 h-9 rounded-[8px] border border-line px-3 font-semibold text-navy-900 hover:bg-navy-50" onClick={() => setRows((r) => [...r, { name: "", values: "", visible: true, variation: false }])}>Add attribute</button>
    </div>
  );
}
