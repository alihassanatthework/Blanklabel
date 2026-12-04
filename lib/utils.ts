import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

/** Per-label prices: 3-4 decimals, e.g. $0.0359 */
export const perLabelMoney = (n: number) => {
  const digits = n >= 0.1 ? 3 : 4;
  return `$${n.toFixed(digits)}`;
};

export const formatInt = (n: number) => Math.round(n).toLocaleString("en-US");

export const formatSize = (w: number, l: number) => `${trimNum(w)} x ${trimNum(l)}`;

export const trimNum = (n: number) => String(Number(n.toFixed(3)));

export function randomRef(prefix: string, digits: number) {
  let s = "";
  for (let i = 0; i < digits; i++) s += Math.floor(Math.random() * 10);
  return `${prefix}-${s}`;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "1 label per sheet" / "500 labels per stack". */
export const labelsPer = (p: { labelsPerUnit: number; unitName: string }) =>
  `${formatInt(p.labelsPerUnit)} ${p.labelsPerUnit === 1 ? "label" : "labels"} per ${p.unitName}`;

/**
 * A media-library URL at another size: "/media/12" (original, full quality) -> "/media/12/large" etc.
 * Non-media URLs are returned unchanged.
 */
export const mediaSize = (src: string, size: "full" | "large" | "medium" | "thumb") => {
  const m = /^\/media\/(\d+)(?:\/(?:large|medium|thumb))?$/.exec(src);
  if (!m) return src;
  return size === "full" ? `/media/${m[1]}` : `/media/${m[1]}/${size}`;
};
