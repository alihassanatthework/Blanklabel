"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface MediaItem { id: number; title: string; filename: string; mime: string; size: number; width: number | null; height: number | null; alt: string; url: string; thumb: string | null; medium: string | null }

const ctl = "h-9 rounded-[8px] border border-line px-2 text-sm focus:border-navy-700 focus:outline-none";
const ghost = "h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

/** Drag-and-drop uploader with per-file progress. Calls onDone after the batch finishes. */
export function Uploader({ onDone }: { onDone?: (ids: number[]) => void }) {
  const [files, setFiles] = useState<{ name: string; pct: number; error?: string; done?: boolean }[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const upload = useCallback(async (list: File[]) => {
    if (!list.length) return;
    setFiles(list.map((f) => ({ name: f.name, pct: 0 })));
    const ids: number[] = [];
    for (let i = 0; i < list.length; i++) {
      await new Promise<void>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/admin/media");
        xhr.upload.onprogress = (e) => e.lengthComputable && setFiles((p) => p.map((f, j) => (j === i ? { ...f, pct: Math.round((e.loaded / e.total) * 100) } : f)));
        xhr.onload = () => {
          let err: string | undefined;
          try {
            const r = JSON.parse(xhr.responseText);
            if (r.results?.[0]?.error) err = r.results[0].error;
            else if (r.error) err = r.error;
            else if (r.results?.[0]?.id) ids.push(r.results[0].id);
          } catch { err = "Upload failed"; }
          setFiles((p) => p.map((f, j) => (j === i ? { ...f, pct: 100, done: !err, error: err } : f)));
          resolve();
        };
        xhr.onerror = () => { setFiles((p) => p.map((f, j) => (j === i ? { ...f, error: "Network error" } : f))); resolve(); };
        const fd = new FormData();
        fd.append("files", list[i]);
        xhr.send(fd);
      });
    }
    onDone?.(ids);
  }, [onDone]);

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void upload([...e.dataTransfer.files]); }}
        className={`flex flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed p-8 text-center text-sm ${over ? "border-navy-700 bg-navy-50" : "border-line bg-white"}`}
      >
        <p className="font-semibold text-navy-900">Drop files to upload</p>
        <p className="text-ink-600">or</p>
        <button type="button" className={ghost} onClick={() => input.current?.click()}>Select files</button>
        <input ref={input} type="file" multiple hidden onChange={(e) => void upload([...(e.target.files ?? [])])} />
      </div>
      {files.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {files.map((f, i) => (
            <li key={i}>
              <div className="flex justify-between"><span className="truncate">{f.name}</span><span className={f.error ? "text-danger" : "text-ink-600"}>{f.error ?? (f.done ? "Done" : `${f.pct}%`)}</span></div>
              <div className="h-1.5 rounded bg-navy-50"><div className={`h-1.5 rounded ${f.error ? "bg-danger" : "bg-navy-700"}`} style={{ width: `${f.pct}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Modal library: browse, search, filter by type, upload, pick one or many. */
export function MediaPicker({ open, onClose, onPick, multiple = false, type = "" }: { open: boolean; onClose: () => void; onPick: (items: MediaItem[]) => void; multiple?: boolean; type?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [q, setQ] = useState("");
  const [tp, setTp] = useState(type);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [sel, setSel] = useState<MediaItem[]>([]);
  const [tab, setTab] = useState<"library" | "upload">("library");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    if (!open || tab !== "library") return;
    const ctrl = new AbortController();
    const p = new URLSearchParams({ page: String(page), per: "24", q, type: tp });
    fetch(`/api/admin/media?${p}`, { signal: ctrl.signal }).then((r) => r.json()).then((d) => { setItems((prev) => (page === 1 ? d.items : [...prev, ...d.items])); setTotal(d.total); }).catch(() => {});
    return () => ctrl.abort();
  }, [open, q, tp, page, tab, reload]);

  const toggle = (m: MediaItem) => setSel((s) => (multiple ? (s.some((x) => x.id === m.id) ? s.filter((x) => x.id !== m.id) : [...s, m]) : [m]));
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(920px,95vw)] rounded-[16px] border border-line p-0 shadow-xl backdrop:bg-black/40">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <div className="flex gap-1 text-sm font-semibold">
          {(["library", "upload"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`rounded px-3 py-1 ${tab === t ? "bg-navy-700 text-white" : "text-navy-900 hover:bg-navy-50"}`}>{t === "library" ? "Media library" : "Upload files"}</button>
          ))}
        </div>
        <button type="button" onClick={onClose} className={ghost}>Close</button>
      </div>
      <div className="max-h-[65vh] overflow-y-auto p-5">
        {tab === "upload" ? (
          <Uploader onDone={() => { setPage(1); setReload((n) => n + 1); setTab("library"); }} />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-2">
              <select className={ctl} value={tp} onChange={(e) => { setPage(1); setTp(e.target.value); }} aria-label="Type"><option value="">All media</option><option value="image">Images</option><option value="document">Documents</option><option value="video">Video</option></select>
              <input className={ctl} type="search" placeholder="Search media" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} />
            </div>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {items.map((m) => {
                const on = sel.some((x) => x.id === m.id);
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => toggle(m)} aria-pressed={on} className={`relative block aspect-square w-full overflow-hidden rounded-[10px] border-2 bg-navy-50 ${on ? "border-navy-700 ring-2 ring-navy-700" : "border-transparent"}`} title={m.filename}>
                      {m.thumb ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={m.thumb} alt={m.alt} className="size-full object-cover" /> : <span className="flex size-full items-center justify-center p-1 text-xs break-all">{m.filename}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {items.length === 0 && <p className="py-10 text-center text-sm text-ink-600">No media found.</p>}
            {items.length < total && <div className="mt-4 text-center"><button type="button" className={ghost} onClick={() => setPage((p) => p + 1)}>Load more</button></div>}
          </>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
        <span className="text-ink-600">{sel.length} selected</span>
        <button type="button" disabled={!sel.length} onClick={() => { onPick(sel); setSel([]); onClose(); }} className="h-9 rounded-[8px] bg-navy-700 px-4 font-semibold text-white disabled:opacity-40">{multiple ? "Insert selected" : "Use this media"}</button>
      </div>
    </dialog>
  );
}
