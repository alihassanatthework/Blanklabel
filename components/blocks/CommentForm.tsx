"use client";

import { useState } from "react";

export function CommentForm({ postId, parentId, requireEmail }: { postId: number; parentId?: number; requireEmail: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "approved" | "pending" | "error">("idle");
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    const res = await fetch("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId, parentId, author: f.get("author"), email: f.get("email"), content: f.get("content"), website: f.get("website") }) });
    const d = (await res.json().catch(() => ({}))) as { error?: string; status?: string };
    if (!res.ok) { setErr(d.error ?? "Couldn't post your comment."); return setState("error"); }
    setState(d.status === "approved" ? "approved" : "pending");
    e.currentTarget.reset();
  };
  if (state === "approved" || state === "pending") return <p role="status" className="rounded-[10px] bg-teal-600/10 p-3 text-sm text-teal-700">{state === "approved" ? "Thanks! Your comment is live: refresh to see it." : "Thanks! Your comment is awaiting moderation."}</p>;
  const c = "h-10 w-full rounded-[8px] border border-line px-3 text-sm";
  return (
    <form onSubmit={submit} className="space-y-3">
      <textarea name="content" required rows={4} className="w-full rounded-[8px] border border-line px-3 py-2 text-sm" placeholder="Write a comment" aria-label="Comment" />
      <div className="grid gap-3 sm:grid-cols-2"><input name="author" required placeholder="Name" className={c} aria-label="Name" /><input name="email" type="email" required={requireEmail} placeholder="Email (not published)" className={c} aria-label="Email" /></div>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      {state === "error" && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button disabled={state === "busy"} className="h-10 rounded-[10px] bg-navy-700 px-5 font-semibold text-white hover:bg-navy-900 disabled:opacity-60">Post comment</button>
    </form>
  );
}
