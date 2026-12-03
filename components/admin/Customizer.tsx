"use client";

import { useRef, useState } from "react";
import { publishCustomizer, saveCustomizerDraft, discardCustomizerDraft } from "@/app/admin/appearance/actions";
import type { AppearanceCfg } from "@/lib/server/appearance";

const f = "h-9 w-full rounded-[8px] border border-line px-2 text-sm";
const btn = "h-9 rounded-[8px] bg-navy-700 px-3 text-sm font-semibold text-white hover:bg-navy-900";
const ghost = "h-9 rounded-[8px] border border-line px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

/** Theme customizer: colour and CSS changes are applied live to the preview frame; Save draft / Publish persist them. */
export function Customizer({ draft, hasDraft }: { draft: AppearanceCfg; hasDraft: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [v, setV] = useState(draft);
  const doc = () => frame.current?.contentDocument ?? null;
  const apply = (next: AppearanceCfg) => {
    const d = doc();
    if (!d) return;
    const r = d.documentElement.style;
    r.setProperty("--color-navy-900", next.navy900); r.setProperty("--color-navy-700", next.navy700); r.setProperty("--color-action-500", next.action); r.setProperty("--color-teal-600", next.teal);
    let el = d.getElementById("bl-live-css");
    if (!el) { el = d.createElement("style"); el.id = "bl-live-css"; d.head.appendChild(el); }
    el.textContent = next.customCss.replace(/<\/?style/gi, "");
  };
  const set = <K extends keyof AppearanceCfg>(k: K, val: AppearanceCfg[K]) => { const n = { ...v, [k]: val }; setV(n); apply(n); };
  const color = (k: "navy900" | "navy700" | "action" | "teal", label: string) => (
    <label className="flex items-center justify-between gap-2 text-sm">{label}<span className="flex items-center gap-2"><input type="color" value={v[k]} onChange={(e) => set(k, e.target.value)} aria-label={label} /><input value={v[k]} onChange={(e) => set(k, e.target.value)} className={`${f} w-24 font-mono`} aria-label={`${label} hex`} /></span></label>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <form className="space-y-4 rounded-[14px] border border-line bg-white p-4">
        <fieldset className="space-y-2"><legend className="mb-1 font-semibold text-navy-900">Colours</legend>{color("navy900", "Dark navy (headers)")}{color("navy700", "Navy (links, buttons)")}{color("action", "Action (CTA)")}{color("teal", "Accent teal")}</fieldset>
        <fieldset className="space-y-2"><legend className="mb-1 font-semibold text-navy-900">Announcement bar</legend>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="announceOn" checked={v.announceOn} onChange={(e) => set("announceOn", e.target.checked)} /> Replace the rotating messages</label>
          <input name="announce" value={v.announce} onChange={(e) => set("announce", e.target.value)} className={f} placeholder="Message" aria-label="Announcement" /><input name="announceLink" value={v.announceLink} onChange={(e) => set("announceLink", e.target.value)} className={f} placeholder="Link (optional)" aria-label="Announcement link" /></fieldset>
        <fieldset className="space-y-2"><legend className="mb-1 font-semibold text-navy-900">Footer</legend><input name="footerText" value={v.footerText} onChange={(e) => set("footerText", e.target.value)} className={f} placeholder="Extra footer line" aria-label="Footer text" />
          <textarea name="social" rows={3} value={v.social} onChange={(e) => set("social", e.target.value)} className="w-full rounded-[8px] border border-line p-2 text-sm" placeholder={"Facebook|https://facebook.com/…\nInstagram|https://…"} aria-label="Social links" /></fieldset>
        <fieldset className="space-y-2"><legend className="mb-1 font-semibold text-navy-900">Additional CSS</legend><textarea name="customCss" rows={6} value={v.customCss} onChange={(e) => set("customCss", e.target.value)} className="w-full rounded-[8px] border border-line p-2 font-mono text-xs" aria-label="Custom CSS" /></fieldset>
        <div className="hidden"><input name="navy900" value={v.navy900} readOnly /><input name="navy700" value={v.navy700} readOnly /><input name="action" value={v.action} readOnly /><input name="teal" value={v.teal} readOnly />
          <input name="ga4" value={v.ga4} readOnly /><input name="gtm" value={v.gtm} readOnly /><input name="metaPixel" value={v.metaPixel} readOnly /><input name="headHtml" value={v.headHtml} readOnly /><input name="bodyHtml" value={v.bodyHtml} readOnly /></div>
        <div className="flex flex-wrap gap-2"><button formAction={saveCustomizerDraft} className={ghost}>Save draft</button><button formAction={publishCustomizer} className={btn}>Publish</button>{hasDraft && <button formAction={discardCustomizerDraft} className={ghost}>Discard draft</button>}</div>
        <p className="text-xs text-ink-600">Colour and CSS changes preview live. Announcement and footer text appear after publishing.</p>
      </form>
      <div className="overflow-hidden rounded-[14px] border border-line bg-white">
        <div className="flex gap-1 border-b border-line p-2 text-xs"><button type="button" className={ghost} onClick={() => frame.current?.setAttribute("style", "width:100%;height:760px")}>Desktop</button><button type="button" className={ghost} onClick={() => frame.current?.setAttribute("style", "width:390px;height:760px;margin:0 auto;display:block")}>Mobile</button></div>
        <iframe ref={frame} src="/" title="Live preview" style={{ width: "100%", height: 760 }} onLoad={() => apply(v)} />
      </div>
    </div>
  );
}
