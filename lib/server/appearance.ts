import "server-only";
import { cfg } from "./config";

export interface AppearanceCfg {
  navy900: string; navy700: string; action: string; teal: string;
  announceOn: boolean; announce: string; announceLink: string; footerText: string; customCss: string;
  social: string; // "Label|https://url" per line
  ga4: string; gtm: string; metaPixel: string; headHtml: string; bodyHtml: string;
}
export const APPEARANCE_DEFAULTS: AppearanceCfg = { navy900: "#0b1f3a", navy700: "#1f3a5f", action: "#b94d0e", teal: "#2e7d6b", announceOn: false, announce: "", announceLink: "", footerText: "", customCss: "", social: "", ga4: "", gtm: "", metaPixel: "", headHtml: "", bodyHtml: "" };

/** Published customizer values. A draft lives under key "appearance_draft" until published. */
export const getAppearance = () => cfg("appearance", APPEARANCE_DEFAULTS);
export const getAppearanceDraft = async () => ({ ...(await getAppearance()), ...(await cfg("appearance_draft", {} as Partial<AppearanceCfg>)) });

const hex = (v: string, d: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
/** CSS variable overrides + admin custom CSS, safe to inline in <style>. */
export function appearanceCss(a: AppearanceCfg): string {
  const vars = `:root{--color-navy-900:${hex(a.navy900, "#0b1f3a")};--color-navy-700:${hex(a.navy700, "#1f3a5f")};--color-action-500:${hex(a.action, "#b94d0e")};--color-teal-600:${hex(a.teal, "#2e7d6b")}}`;
  return `${vars}\n${a.customCss.replace(/<\/?style/gi, "")}`;
}
export const idOnly = (v: string) => (/^[A-Za-z0-9_-]{3,30}$/.test(v.trim()) ? v.trim() : "");
