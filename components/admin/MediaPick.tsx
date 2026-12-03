"use client";

import { useState } from "react";
import { MediaPicker, type MediaItem } from "./MediaPicker";

const ghost = "h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

/** Single image field: shows a preview, opens the media library, submits the media id in a hidden input. */
export function MediaPick({ name, value, label = "Image" }: { name: string; value: number | null; label?: string }) {
  const [id, setId] = useState<number | null>(value);
  const [open, setOpen] = useState(false);
  return (
    <div className="text-sm">
      <span className="mb-1 block font-semibold text-navy-900">{label}</span>
      <input type="hidden" name={name} value={id ?? ""} />
      <div className="flex items-center gap-3">
        {id ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/media/${id}/thumb`} alt="" className="size-16 rounded-[10px] border border-line object-cover" /> : <div className="flex size-16 items-center justify-center rounded-[10px] border border-dashed border-line text-xs text-ink-600">None</div>}
        <button type="button" className={ghost} onClick={() => setOpen(true)}>{id ? "Change" : "Choose image"}</button>
        {id && <button type="button" className={ghost} onClick={() => setId(null)}>Remove</button>}
      </div>
      <MediaPicker open={open} onClose={() => setOpen(false)} type="image" onPick={(m: MediaItem[]) => setId(m[0]?.id ?? null)} />
    </div>
  );
}

/** Gallery field: several images, reorderable with arrows. Submits ids as a comma-separated hidden input. */
export function MediaGallery({ name, value, label = "Gallery" }: { name: string; value: number[]; label?: string }) {
  const [ids, setIds] = useState<number[]>(value);
  const [open, setOpen] = useState(false);
  const move = (i: number, d: number) => setIds((a) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
  return (
    <div className="text-sm">
      <span className="mb-1 block font-semibold text-navy-900">{label}</span>
      <input type="hidden" name={name} value={ids.join(",")} />
      <ul className="mb-2 flex flex-wrap gap-2">
        {ids.map((id, i) => (
          <li key={id} className="w-20 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/${id}/thumb`} alt="" className="size-20 rounded-[10px] border border-line object-cover" />
            <div className="mt-0.5 flex justify-center gap-1 text-xs">
              <button type="button" onClick={() => move(i, -1)} aria-label="Move left">←</button>
              <button type="button" onClick={() => move(i, 1)} aria-label="Move right">→</button>
              <button type="button" onClick={() => setIds(ids.filter((x) => x !== id))} aria-label="Remove" className="text-danger">✕</button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className={ghost} onClick={() => setOpen(true)}>Add images</button>
      <MediaPicker open={open} onClose={() => setOpen(false)} multiple type="image" onPick={(m) => setIds((a) => [...a, ...m.map((x) => x.id).filter((x) => !a.includes(x))])} />
    </div>
  );
}
