"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const MAX = 4;
const EDGE = 1600;

/** Shrink a photo in the browser (max 1600px JPEG) so phone pictures upload quickly and fit the upload limit. */
async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const scale = Math.min(1, EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  if (!blob) throw new Error("encode");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** "Add photos" control for the review form: up to 4 pictures, previewed, removable; submitted as the "photos" field. */
export function ReviewPhotos() {
  const field = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f.file));
    if (field.current) field.current.files = dt.files;
  }, [files]);
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const room = MAX - files.length;
    const picked = [...list].slice(0, room);
    if (list.length > room) setError(`You can add up to ${MAX} photos.`);
    setBusy(true);
    const ready: { file: File; url: string }[] = [];
    for (const f of picked) {
      try {
        const small = await shrink(f);
        ready.push({ file: small, url: URL.createObjectURL(small) });
      } catch {
        setError(`"${f.name}" couldn't be read. Please use a JPG or PNG photo.`);
      }
    }
    setBusy(false);
    setFiles((cur) => [...cur, ...ready].slice(0, MAX));
  }

  return (
    <div>
      <p className="text-navy-900 mb-1.5 text-sm font-semibold">
        Photos <span className="text-ink-600 font-normal">(optional, up to {MAX})</span>
      </p>
      <input ref={field} type="file" name="photos" multiple hidden />
      <div className="flex flex-wrap gap-3">
        {files.map((f, i) => (
          <div key={f.url} className="border-line relative size-24 overflow-hidden rounded-[10px] border bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={`Photo ${i + 1}`} className="size-full object-cover" />
            <button
              type="button"
              onClick={() => { URL.revokeObjectURL(f.url); setFiles((cur) => cur.filter((x) => x !== f)); }}
              className="absolute top-1 right-1 rounded-full bg-white/90 p-1 text-ink-900 shadow hover:bg-white"
              aria-label={`Remove photo ${i + 1}`}
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </div>
        ))}
        {files.length < MAX && (
          <label className="border-line text-navy-700 hover:border-navy-700 flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border-2 border-dashed bg-white text-xs font-semibold focus-within:ring-2 focus-within:ring-navy-700">
            {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <ImagePlus aria-hidden className="size-5" />}
            {busy ? "Adding..." : "Add photos"}
            <input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>
      {error && <p role="alert" className="text-danger mt-2 text-sm">{error}</p>}
      <p className="text-ink-600 mt-1.5 text-xs">Show the labels you received, on the roll or on your packages. Photos are checked with your review.</p>
    </div>
  );
}
