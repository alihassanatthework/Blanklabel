"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50" onClick={async () => { try { await navigator.clipboard.writeText(text.startsWith("/") ? location.origin + text : text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* ignore */ } }}>
      {done ? "Copied" : label}
    </button>
  );
}
