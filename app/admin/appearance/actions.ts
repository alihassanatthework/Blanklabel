"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import type { Block } from "@/lib/blocks";
import { sanitizeBlocks } from "@/lib/blocks";
import { requireStaff } from "@/lib/server/auth";
import { APPEARANCE_DEFAULTS, type AppearanceCfg } from "@/lib/server/appearance";
import { saveCfg } from "@/lib/server/config";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { SECTION_LABELS, type SectionCfg } from "@/lib/server/homepage";
import { bool, flash, intOr, str } from "@/lib/server/kit";

const hex = (v: string, d: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
function readAppearance(fd: FormData): AppearanceCfg {
  const d = APPEARANCE_DEFAULTS;
  return {
    navy900: hex(str(fd, "navy900"), d.navy900), navy700: hex(str(fd, "navy700"), d.navy700), action: hex(str(fd, "action"), d.action), teal: hex(str(fd, "teal"), d.teal),
    announceOn: bool(fd, "announceOn"), announce: str(fd, "announce", 200), announceLink: str(fd, "announceLink", 300), footerText: str(fd, "footerText", 300), customCss: str(fd, "customCss", 20000),
    social: str(fd, "social", 1000), ga4: str(fd, "ga4", 30), gtm: str(fd, "gtm", 30), metaPixel: str(fd, "metaPixel", 30), headHtml: str(fd, "headHtml", 5000), bodyHtml: str(fd, "bodyHtml", 5000),
  };
}
const BACK = "/admin/appearance/customize";
export async function saveCustomizerDraft(fd: FormData) {
  await requireStaff("appearance");
  await saveCfg("appearance_draft", readAppearance(fd));
  flash(BACK, "Draft saved. It is not live until you publish.", "info");
}
export async function publishCustomizer(fd: FormData) {
  const user = await requireStaff("appearance");
  const v = readAppearance(fd);
  const { getAppearance } = await import("@/lib/server/appearance");
  const cur = await getAppearance();
  await saveCfg("appearance", { ...v, ga4: cur.ga4, gtm: cur.gtm, metaPixel: cur.metaPixel, headHtml: cur.headHtml, bodyHtml: cur.bodyHtml });
  await (await getDb()).query("delete from settings where key = 'appearance_draft'");
  await audit(user.id, "appearance.publish", "settings", "appearance");
  revalidateTag("settings"); revalidatePath("/", "layout");
  flash(BACK, "Published.");
}
export async function discardCustomizerDraft() {
  await requireStaff("appearance");
  await (await getDb()).query("delete from settings where key = 'appearance_draft'");
  flash(BACK, "Draft discarded.", "info");
}

/* ---------- menus ---------- */
export interface MenuItem { label: string; url: string; children: MenuItem[] }
/** "Label | /url" per line; leading dashes nest ("- Child", "-- Grandchild"). */
export async function parseMenu(text: string): Promise<MenuItem[]> {
  const root: MenuItem[] = [], stack: MenuItem[][] = [root];
  for (const line of text.split("\n")) {
    const m = line.trim().match(/^(-*)\s*(.+?)\s*\|\s*(\S+)\s*$/);
    if (!m) continue;
    const depth = Math.min(m[1].length, stack.length - 1, 3);
    const item: MenuItem = { label: m[2].slice(0, 80), url: /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(m[3]) ? m[3].slice(0, 500) : "#", children: [] };
    stack.length = depth + 1;
    stack[depth].push(item);
    stack.push(item.children);
  }
  return root;
}
export async function saveMenu(fd: FormData) {
  const user = await requireStaff("appearance");
  const id = Number(str(fd, "id")) || null, name = str(fd, "name", 80);
  if (!name) flash("/admin/appearance/menus", "Give the menu a name.", "error");
  const items = await parseMenu(str(fd, "items", 20000));
  const loc = str(fd, "location", 20) || null;
  const db = await getDb();
  if (loc) await db.query("update menus set location = null where location = $1 and ($2::bigint is null or id <> $2)", [loc, id]);
  let mid = id;
  if (id) await db.query("update menus set name=$2, location=$3, items=$4::jsonb where id=$1", [id, name, loc, JSON.stringify(items)]);
  else mid = (await db.query<{ id: number }>("insert into menus(name, location, items) values($1,$2,$3::jsonb) returning id", [name, loc, JSON.stringify(items)])).rows[0].id;
  await audit(user.id, "menu.save", "menu", String(mid));
  revalidateTag("settings");
  flash(`/admin/appearance/menus?id=${mid}`, "Menu saved.");
}
export async function deleteMenu(fd: FormData) {
  await requireStaff("appearance");
  await (await getDb()).query("delete from menus where id = $1", [Number(str(fd, "id"))]);
  flash("/admin/appearance/menus", "Menu deleted.");
}

/* ---------- widgets ---------- */
export async function saveWidgets(fd: FormData) {
  const user = await requireStaff("appearance");
  const out: Record<string, Block[]> = {};
  for (const area of ["blog_sidebar", "footer_extra"]) { let raw: unknown = []; try { raw = JSON.parse(String(fd.get(area) ?? "[]")); } catch { /* keep empty */ } out[area] = sanitizeBlocks(raw, false); }
  await saveCfg("widgets", out);
  await audit(user.id, "widgets.save", "settings", "widgets");
  revalidateTag("settings"); revalidatePath("/blog");
  flash("/admin/appearance/widgets", "Widgets saved.");
}

/* ---------- homepage ---------- */
export async function saveHomepage(fd: FormData) {
  const user = await requireStaff("appearance");
  const ids = Object.keys(SECTION_LABELS);
  const rows = ids.map((id) => ({ id, order: intOr(fd, `order_${id}`, 99), enabled: bool(fd, `on_${id}`), from: str(fd, `from_${id}`, 30) || undefined, to: str(fd, `to_${id}`, 30) || undefined }));
  rows.sort((a, b) => a.order - b.order);
  const sections: SectionCfg[] = rows.map(({ id, enabled, from, to }) => ({ id, enabled, from, to }));
  let raw: unknown = []; try { raw = JSON.parse(String(fd.get("blocks") ?? "[]")); } catch { /* keep empty */ }
  await saveCfg("homepage", { sections, blocks: sanitizeBlocks(raw, false) });
  await audit(user.id, "homepage.save", "settings", "homepage");
  revalidateTag("settings"); revalidatePath("/");
  flash("/admin/appearance/homepage", "Homepage saved.");
}
