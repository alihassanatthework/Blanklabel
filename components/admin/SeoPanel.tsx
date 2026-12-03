"use client";

import { useState } from "react";

export interface SeoData { title?: string; description?: string; focus?: string; canonical?: string; noindex?: boolean; ogTitle?: string; ogDescription?: string; ogImage?: string; twitterCard?: string }

const f = "h-9 w-full rounded-[8px] border border-line px-2 text-sm focus:border-navy-700 focus:outline-none";

/** Yoast-style SEO box: fields with a live Google snippet preview and score hints. Submits seo_* fields. */
export function SeoPanel({ seo = {}, fallbackTitle, fallbackDesc, url, content = "" }: { seo?: SeoData; fallbackTitle: string; fallbackDesc: string; url: string; content?: string }) {
  const [t, setT] = useState(seo.title ?? "");
  const [d, setD] = useState(seo.description ?? "");
  const [k, setK] = useState(seo.focus ?? "");
  const title = t || fallbackTitle, desc = d || fallbackDesc;
  const hints: [boolean, string][] = [
    [title.length >= 30 && title.length <= 60, `Title length ${title.length} (aim for 30-60)`],
    [desc.length >= 70 && desc.length <= 160, `Description length ${desc.length} (aim for 70-160)`],
    [!k || title.toLowerCase().includes(k.toLowerCase()), "Focus keyword appears in the title"],
    [!k || desc.toLowerCase().includes(k.toLowerCase()), "Focus keyword appears in the description"],
    [!k || !content || content.toLowerCase().includes(k.toLowerCase()), "Focus keyword appears in the content"],
  ];
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-[10px] border border-line bg-white p-3">
        <p className="truncate text-xs text-teal-700">{url}</p>
        <p className="truncate text-lg text-[#1a0dab]">{title.slice(0, 70) || "Untitled"}</p>
        <p className="line-clamp-2 text-[13px] text-ink-600">{desc.slice(0, 170) || "No description"}</p>
      </div>
      <label className="block"><span className="mb-1 block font-semibold text-navy-900">SEO title</span><input name="seo_title" value={t} onChange={(e) => setT(e.target.value)} placeholder={fallbackTitle} className={f} /></label>
      <label className="block"><span className="mb-1 block font-semibold text-navy-900">Meta description</span><textarea name="seo_description" value={d} onChange={(e) => setD(e.target.value)} placeholder={fallbackDesc} rows={2} className="w-full rounded-[8px] border border-line px-2 py-1.5 text-sm" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="mb-1 block font-semibold text-navy-900">Focus keyword</span><input name="seo_focus" value={k} onChange={(e) => setK(e.target.value)} className={f} /></label>
        <label className="block"><span className="mb-1 block font-semibold text-navy-900">Canonical URL</span><input name="seo_canonical" defaultValue={seo.canonical ?? ""} className={f} /></label>
        <label className="block"><span className="mb-1 block font-semibold text-navy-900">Open Graph title</span><input name="seo_ogTitle" defaultValue={seo.ogTitle ?? ""} className={f} /></label>
        <label className="block"><span className="mb-1 block font-semibold text-navy-900">Open Graph image URL</span><input name="seo_ogImage" defaultValue={seo.ogImage ?? ""} className={f} /></label>
      </div>
      <label className="block"><span className="mb-1 block font-semibold text-navy-900">Open Graph / Twitter description</span><input name="seo_ogDescription" defaultValue={seo.ogDescription ?? ""} className={f} /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="seo_noindex" defaultChecked={!!seo.noindex} /> Hide this page from search engines (noindex)</label>
      <ul className="space-y-0.5 text-xs">{hints.map(([ok, msg], i) => <li key={i} className={ok ? "text-teal-700" : "text-amber-700"}>{ok ? "✓" : "•"} {msg}</li>)}</ul>
    </div>
  );
}
