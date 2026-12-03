"use client";

import { useEffect, useRef, useState } from "react";

/** Autosaves the surrounding form every 30s (as a revision, not a live edit) and keeps the post lock alive. */
export function Autosave({ postId }: { postId: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [msg, setMsg] = useState("");
  const last = useRef("");
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const tick = async () => {
      const fd = new FormData(form);
      const snap = JSON.stringify([fd.get("title"), fd.get("blocks"), fd.get("excerpt")]);
      const changed = snap !== last.current && last.current !== "";
      last.current ||= snap;
      try {
        const res = await fetch("/api/admin/posts/autosave", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: postId, title: fd.get("title"), blocks: fd.get("blocks"), excerpt: fd.get("excerpt"), save: changed }) });
        const d = (await res.json()) as { lockedBy?: string | null; saved?: boolean };
        if (d.lockedBy) setMsg(`${d.lockedBy} is also editing this item.`);
        else if (d.saved) { last.current = snap; setMsg(`Draft autosaved ${new Date().toLocaleTimeString()}`); }
      } catch { /* offline: try again next tick */ }
    };
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, [postId]);
  return <span ref={ref} className="text-xs text-ink-600" role="status">{msg}</span>;
}
