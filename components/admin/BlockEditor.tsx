"use client";

import { useState } from "react";
import { BLOCK_LABELS, type Block, newBlock } from "@/lib/blocks";
import { MediaPicker, type MediaItem } from "./MediaPicker";

const f = "w-full rounded-[8px] border border-line px-2 py-1.5 text-sm focus:border-navy-700 focus:outline-none";
const ghost = "h-8 rounded-[8px] border border-line px-2 text-xs font-semibold text-navy-900 hover:bg-navy-50 disabled:opacity-40";

/** In-house block editor. Serialises the blocks as JSON into a hidden input named `name`. */
export function BlockEditor({ name, initial, allowHtml }: { name: string; initial: Block[]; allowHtml: boolean }) {
  const [blocks, setBlocks] = useState<Block[]>(initial.length ? initial : [newBlock("paragraph")]);
  const [pick, setPick] = useState<number | null>(null);
  const set = (i: number, b: Block) => setBlocks((a) => a.map((x, j) => (j === i ? b : x)));
  const move = (i: number, d: number) => setBlocks((a) => { const b = [...a], j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
  const types = (Object.keys(BLOCK_LABELS) as Block["type"][]).filter((t) => t !== "html" || allowHtml);
  return (
    <div className="space-y-3">
      <input type="hidden" name={name} value={JSON.stringify(blocks)} />
      {blocks.map((b, i) => (
        <div key={i} className="rounded-[12px] border border-line bg-white p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-600">{BLOCK_LABELS[b.type]}</span>
            <span className="flex gap-1">
              <button type="button" className={ghost} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
              <button type="button" className={ghost} onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label="Move down">↓</button>
              <button type="button" className={ghost} onClick={() => setBlocks((a) => [...a.slice(0, i + 1), JSON.parse(JSON.stringify(a[i])), ...a.slice(i + 1)])}>Duplicate</button>
              <button type="button" className={ghost} onClick={() => setBlocks((a) => a.filter((_, j) => j !== i))}>Delete</button>
            </span>
          </div>
          {b.type === "paragraph" && <textarea className={f} rows={4} value={b.text} onChange={(e) => set(i, { ...b, text: e.target.value })} placeholder="Write something… **bold**, *italic*, [link](https://…). Blank line = new paragraph." />}
          {b.type === "heading" && <div className="flex gap-2"><select className={`${f} w-24`} value={b.level} onChange={(e) => set(i, { ...b, level: Number(e.target.value) as 2 | 3 | 4 })} aria-label="Level">{[2, 3, 4].map((l) => <option key={l} value={l}>H{l}</option>)}</select><input className={f} value={b.text} onChange={(e) => set(i, { ...b, text: e.target.value })} placeholder="Heading" /></div>}
          {b.type === "list" && <div className="space-y-2"><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={b.ordered} onChange={(e) => set(i, { ...b, ordered: e.target.checked })} /> Numbered list</label><textarea className={f} rows={4} value={b.items.join("\n")} onChange={(e) => set(i, { ...b, items: e.target.value.split("\n") })} placeholder="One item per line" /></div>}
          {b.type === "quote" && <div className="space-y-2"><textarea className={f} rows={3} value={b.text} onChange={(e) => set(i, { ...b, text: e.target.value })} placeholder="Quote" /><input className={f} value={b.cite} onChange={(e) => set(i, { ...b, cite: e.target.value })} placeholder="Citation" /></div>}
          {b.type === "image" && (
            <div className="space-y-2">
              <div className="flex items-center gap-3">{b.mediaId ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/media/${b.mediaId}/thumb`} alt="" className="size-20 rounded-[10px] border border-line object-cover" /> : <span className="text-xs text-ink-600">No image selected</span>}<button type="button" className={ghost} onClick={() => setPick(i)}>{b.mediaId ? "Replace" : "Choose image"}</button></div>
              <input className={f} value={b.alt} onChange={(e) => set(i, { ...b, alt: e.target.value })} placeholder="Alt text" /><input className={f} value={b.caption} onChange={(e) => set(i, { ...b, caption: e.target.value })} placeholder="Caption" />
            </div>
          )}
          {b.type === "button" && <div className="grid gap-2 sm:grid-cols-2"><input className={f} value={b.text} onChange={(e) => set(i, { ...b, text: e.target.value })} placeholder="Button text" /><input className={f} value={b.href} onChange={(e) => set(i, { ...b, href: e.target.value })} placeholder="/shop or https://…" /></div>}
          {b.type === "separator" && <hr className="border-line" />}
          {b.type === "html" && <textarea className={`${f} font-mono`} rows={6} value={b.html} onChange={(e) => set(i, { ...b, html: e.target.value })} placeholder="<div>…</div> (scripts and event handlers are removed)" />}
          {b.type === "products" && <input className={f} value={b.skus} onChange={(e) => set(i, { ...b, skus: e.target.value })} placeholder="Product SKUs, comma-separated" />}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5 rounded-[12px] border border-dashed border-line p-2">
        <span className="text-xs text-ink-600">Add block:</span>
        {types.map((t) => <button type="button" key={t} className={ghost} onClick={() => setBlocks((a) => [...a, newBlock(t)])}>+ {BLOCK_LABELS[t]}</button>)}
      </div>
      <MediaPicker open={pick !== null} onClose={() => setPick(null)} type="image" onPick={(m: MediaItem[]) => { if (pick !== null && m[0]) { const cur = blocks[pick]; if (cur.type === "image") set(pick, { ...cur, mediaId: m[0].id, alt: cur.alt || m[0].alt || "" }); } setPick(null); }} />
    </div>
  );
}
