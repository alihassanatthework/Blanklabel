"use client";

import { useState } from "react";

function score(pw: string) {
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}
const LABEL = ["Too short", "Weak", "Fair", "Good", "Strong"];
const COLOR = ["bg-danger", "bg-danger", "bg-amber-500", "bg-teal-600", "bg-teal-600"];

/** Password input with a strength meter and a generator. */
export function PasswordField({ name = "password", label = "Password", required, autoComplete = "new-password" }: { name?: string; label?: string; required?: boolean; autoComplete?: string }) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const sc = pw ? score(pw) : -1;
  const generate = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
    const a = new Uint32Array(18);
    crypto.getRandomValues(a);
    setPw(Array.from(a, (n) => chars[n % chars.length]).join(""));
    setShow(true);
  };
  return (
    <div className="text-sm">
      <span className="mb-1 block font-semibold text-navy-900">{label}</span>
      <div className="flex gap-2">
        <input name={name} type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} required={required} autoComplete={autoComplete} className="h-9 w-full rounded-[8px] border border-line px-2 text-sm focus:border-navy-700 focus:outline-none" />
        <button type="button" onClick={() => setShow((s) => !s)} className="h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">{show ? "Hide" : "Show"}</button>
        <button type="button" onClick={generate} className="h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">Generate</button>
      </div>
      {sc >= 0 && (
        <div className="mt-1.5" aria-live="polite">
          <div className="h-1.5 w-full rounded bg-navy-50"><div className={`h-1.5 rounded ${COLOR[sc]}`} style={{ width: `${(sc + 1) * 20}%` }} /></div>
          <span className="text-xs text-ink-600">{LABEL[sc]}</span>
        </div>
      )}
    </div>
  );
}
