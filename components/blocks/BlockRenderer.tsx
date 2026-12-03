import Link from "next/link";
import type { ReactNode } from "react";
import { type Block, safeHref } from "@/lib/blocks";
import { loadProducts } from "@/lib/data/products";
import { ProductCard } from "@/components/product/ProductCard";

/** **bold**, *italic* and [text](url) inline formatting; everything else is plain escaped text. */
export function Inline({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={i++}>{m[1]}</strong>);
    else if (m[2]) out.push(<em key={i++}>{m[2]}</em>);
    else out.push(<a key={i++} href={safeHref(m[4])} className="text-navy-700 underline">{m[3]}</a>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export async function BlockRenderer({ blocks }: { blocks: Block[] }) {
  const needProducts = blocks.some((b) => b.type === "products");
  const all = needProducts ? await loadProducts() : [];
  return (
    <div className="space-y-5 text-ink-900">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "paragraph": return b.text.split(/\n{2,}/).map((p, j) => <p key={`${i}-${j}`} className="whitespace-pre-line leading-relaxed"><Inline text={p} /></p>);
          case "heading": { const H = (`h${b.level}`) as "h2" | "h3" | "h4"; return <H key={i} className={b.level === 2 ? "text-h2 pt-3" : "text-h3 pt-2"}><Inline text={b.text} /></H>; }
          case "list": { const L = b.ordered ? "ol" : "ul"; return <L key={i} className={`${b.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-6`}>{b.items.filter(Boolean).map((t, j) => <li key={j}><Inline text={t} /></li>)}</L>; }
          case "quote": return <blockquote key={i} className="border-l-4 border-navy-700 pl-4 italic"><Inline text={b.text} />{b.cite && <footer className="mt-1 text-sm not-italic text-ink-600">{b.cite}</footer>}</blockquote>;
          case "image": return b.mediaId ? <figure key={i}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/media/${b.mediaId}/large`} alt={b.alt} className="h-auto max-w-full rounded-[14px]" loading="lazy" />{b.caption && <figcaption className="mt-1 text-sm text-ink-600">{b.caption}</figcaption>}</figure> : null;
          case "button": return <p key={i}><Link href={safeHref(b.href)} className="inline-flex h-11 items-center rounded-[10px] bg-navy-700 px-5 font-semibold text-white hover:bg-navy-900">{b.text}</Link></p>;
          case "separator": return <hr key={i} className="border-line" />;
          case "html": return <div key={i} dangerouslySetInnerHTML={{ __html: b.html }} />;
          case "products": {
            const skus = b.skus.split(/[\s,]+/).filter(Boolean);
            const items = skus.map((s) => all.find((p) => p.sku === s)).filter((p): p is NonNullable<typeof p> => !!p);
            return <ul key={i} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}</ul>;
          }
        }
      })}
    </div>
  );
}
