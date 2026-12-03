"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const ghost = "h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

/** Crop (drag on the image), rotate, flip, scale. Saves a new media item; the original stays untouched. */
export function ImageEditor({ id, src }: { id: number; src: string }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [crop, setCrop] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [rotate, setRotate] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [scale, setScale] = useState(100);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pos = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const dirty = !!crop || rotate !== 0 || flipH || flipV || scale !== 100;
  const save = async () => {
    setBusy(true); setErr("");
    const res = await fetch("/api/admin/media/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, crop: crop ?? undefined, rotate: rotate || undefined, flipH: flipH || undefined, flipV: flipV || undefined, scale: scale !== 100 ? scale : undefined }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(d.error ?? "Could not edit the image");
    router.push(`/admin/media/${d.id}?notice=${encodeURIComponent("Saved as a new image. The original is unchanged.")}&nt=ok`);
  };
  return (
    <div>
      <div
        ref={box}
        className="relative inline-block max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-[10px] border border-line"
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); const p = pos(e); setStart(p); setCrop({ x: p.x, y: p.y, w: 0.001, h: 0.001 }); }}
        onPointerMove={(e) => { if (!start) return; const p = pos(e); setCrop({ x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.max(0.01, Math.abs(p.x - start.x)), h: Math.max(0.01, Math.abs(p.y - start.y)) }); }}
        onPointerUp={() => setStart(null)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} className="block max-h-[420px] max-w-full" style={{ transform: `rotate(${rotate}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`, transition: "transform .15s" }} />
        {crop && crop.w > 0.02 && <div className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,.45)]" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />}
      </div>
      <p className="mt-1 text-xs text-ink-600">Drag on the image to select a crop area. Rotation and flip apply after the crop.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={ghost} onClick={() => setRotate((r) => (r - 90) % 360)}>⟲ Rotate left</button>
        <button type="button" className={ghost} onClick={() => setRotate((r) => (r + 90) % 360)}>⟳ Rotate right</button>
        <button type="button" className={ghost} onClick={() => setFlipH((v) => !v)}>Flip horizontal</button>
        <button type="button" className={ghost} onClick={() => setFlipV((v) => !v)}>Flip vertical</button>
        <label className="flex items-center gap-1 text-sm">Scale % <input type="number" min={5} max={400} value={scale} onChange={(e) => setScale(Number(e.target.value) || 100)} className="h-9 w-20 rounded-[8px] border border-line px-2" /></label>
        {crop && <button type="button" className={ghost} onClick={() => setCrop(null)}>Clear crop</button>}
        <button type="button" disabled={!dirty || busy} onClick={save} className="h-9 rounded-[8px] bg-navy-700 px-4 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Saving…" : "Save as new image"}</button>
      </div>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}
