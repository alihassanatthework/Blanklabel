/** Content blocks used by posts and pages (stored as JSON in posts.content). Pure module: safe for client and server. */
export type Block =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string; level: 2 | 3 | 4 }
  | { type: "list"; items: string[]; ordered: boolean }
  | { type: "quote"; text: string; cite: string }
  | { type: "image"; mediaId: number | null; alt: string; caption: string }
  | { type: "button"; text: string; href: string }
  | { type: "separator" }
  | { type: "html"; html: string }
  | { type: "products"; skus: string };

export const BLOCK_LABELS: Record<Block["type"], string> = { paragraph: "Paragraph", heading: "Heading", list: "List", quote: "Quote", image: "Image", button: "Button", separator: "Separator", html: "Custom HTML", products: "Product grid" };
export const newBlock = (type: Block["type"]): Block => {
  switch (type) {
    case "paragraph": return { type, text: "" };
    case "heading": return { type, text: "", level: 2 };
    case "list": return { type, items: [""], ordered: false };
    case "quote": return { type, text: "", cite: "" };
    case "image": return { type, mediaId: null, alt: "", caption: "" };
    case "button": return { type, text: "Shop now", href: "/shop" };
    case "separator": return { type };
    case "html": return { type, html: "" };
    case "products": return { type, skus: "" };
  }
};

const s = (v: unknown, max = 20000) => (typeof v === "string" ? v.slice(0, max) : "");
/** Strip scripts, event handlers and javascript: URLs from author-supplied HTML. */
export function cleanHtml(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|link|meta|base|form)\b[\s\S]*?(<\s*\/\s*\1\s*>|$)/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')?\s*javascript:[^"'>\s]*/gi, "$1=$2#");
}
export const safeHref = (h: string) => (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(h.trim()) ? h.trim() : "#");

/** Validate whatever the editor posted into well-formed blocks. `allowHtml` is false for users who cannot publish raw HTML. */
export function sanitizeBlocks(raw: unknown, allowHtml: boolean): Block[] {
  if (!Array.isArray(raw)) return [];
  const out: Block[] = [];
  for (const b of raw.slice(0, 500) as Record<string, unknown>[]) {
    if (!b || typeof b !== "object") continue;
    switch (b.type) {
      case "paragraph": out.push({ type: "paragraph", text: s(b.text) }); break;
      case "heading": out.push({ type: "heading", text: s(b.text, 300), level: b.level === 3 ? 3 : b.level === 4 ? 4 : 2 }); break;
      case "list": out.push({ type: "list", ordered: !!b.ordered, items: (Array.isArray(b.items) ? b.items : []).slice(0, 100).map((i) => s(i, 500)) }); break;
      case "quote": out.push({ type: "quote", text: s(b.text, 3000), cite: s(b.cite, 200) }); break;
      case "image": out.push({ type: "image", mediaId: Number.isInteger(b.mediaId) ? (b.mediaId as number) : null, alt: s(b.alt, 300), caption: s(b.caption, 500) }); break;
      case "button": out.push({ type: "button", text: s(b.text, 80), href: safeHref(s(b.href, 500)) }); break;
      case "separator": out.push({ type: "separator" }); break;
      case "html": if (allowHtml) out.push({ type: "html", html: cleanHtml(s(b.html, 50000)) }); break;
      case "products": out.push({ type: "products", skus: s(b.skus, 500) }); break;
    }
  }
  return out;
}
export const blocksText = (blocks: Block[]) => blocks.map((b) => ("text" in b ? b.text : "items" in b ? b.items.join(" ") : "html" in b ? b.html.replace(/<[^>]+>/g, " ") : "")).join(" ").replace(/\s+/g, " ").trim();
