"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/** Customer photo thumbnails; click one to see it full size (arrow keys / Esc work in the viewer). */
export function ReviewPhotoGallery({ photos, size = "md", label }: { photos: number[]; size?: "sm" | "md"; label: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const move = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (open === null) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [open, move]);

  if (!photos.length) return null;
  return (
    <>
      <ul className="flex flex-wrap gap-2" aria-label={label}>
        {photos.map((id, i) => (
          <li key={id}>
            <button type="button" onClick={() => setOpen(i)} className={cn("border-line block overflow-hidden rounded-[10px] border bg-white hover:opacity-90 focus-visible:ring-2 focus-visible:ring-navy-700 focus-visible:outline-none", size === "sm" ? "size-16" : "size-20")} aria-label={`View customer photo ${i + 1} of ${photos.length}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/review-photo/${id}/thumb`} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Customer photo" className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/85 p-4" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/review-photo/${photos[open]}`} alt={`Customer photo ${open + 1} of ${photos.length}`} className="max-h-[88vh] max-w-full rounded-[10px] object-contain" onClick={(e) => e.stopPropagation()} />
          <button ref={closeBtn} type="button" onClick={() => setOpen(null)} className="absolute top-4 right-4 rounded-full bg-white/90 p-2 text-ink-900 hover:bg-white" aria-label="Close">
            <X aria-hidden className="size-5" />
          </button>
          {photos.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); move(-1); }} className="absolute left-3 rounded-full bg-white/90 p-2 text-ink-900 hover:bg-white" aria-label="Previous photo"><ChevronLeft aria-hidden className="size-5" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); move(1); }} className="absolute right-3 rounded-full bg-white/90 p-2 text-ink-900 hover:bg-white" aria-label="Next photo"><ChevronRight aria-hidden className="size-5" /></button>
              <p className="absolute bottom-4 text-sm text-white/80">{open + 1} / {photos.length}</p>
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
