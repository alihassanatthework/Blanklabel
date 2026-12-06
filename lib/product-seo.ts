import { PRINTER_LABEL } from "./filters";
import type { Product } from "@/types";

/** Size as shoppers type it: 4x6, 4x6.5, 2.625x1, 3/4" circle. */
const num = (n: number) => (n === 0.75 ? "3/4" : n === 0.5 ? ".5" : String(Number(n.toFixed(3))));
export const isCircle = (p: Product) => /circle/i.test(p.name);
export const sizeText = (p: Product) => (isCircle(p) ? `${num(p.widthIn)}" circle` : `${num(p.widthIn)}x${num(p.lengthIn)}`);

const spec = (p: Product, key: string) => (p.specs[key] ?? "").replace(/\s*\(.*?\)\s*/g, "").trim();
const templates = (p: Product) => spec(p, "Compatible templates").replace(/™/g, "").split(/\s*,\s*/).filter(Boolean);
const kind = (p: Product) => (p.material === "direct-thermal" ? "direct thermal" : p.material === "thermal-transfer" ? "thermal transfer" : "");
const printers = (p: Product) => p.printers.filter((x) => x !== "laser-inkjet").map((x) => PRINTER_LABEL[x]);
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const toInt = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const count = (n: number) => n.toLocaleString("en-US");

/** Title used when the admin has not written one (the site name is added by the title template). */
export function defaultSeoTitle(p: Product): string {
  const size = sizeText(p);
  if (p.format === "sheet") {
    const t = templates(p)[0];
    return isCircle(p) ? `${size} Labels, ${p.labelsPerSheet} per Sheet` : `${size} Sheet Labels${t ? ` (${t} Compatible)` : `, ${p.labelsPerSheet} per Sheet`}`;
  }
  if (p.format === "integrated") return p.shortName || p.name;
  const core = p.coreIn ? `, ${p.coreIn}" Core` : "";
  return p.format === "fanfold" ? `${size} ${kind(p)} Fanfold Labels`.replace(/\b\w/g, (c) => c.toUpperCase()) : `${size} ${kind(p)} Labels${core}`.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());
}

/** Meta description used when the admin has not written one. */
export function defaultSeoDescription(p: Product): string {
  const size = sizeText(p);
  if (p.format === "sheet") {
    const t = templates(p);
    return `${size} labels, ${p.labelsPerSheet} per 8.5x11 sheet for laser and inkjet printers.${t.length ? ` Same layout as ${t.slice(0, 2).join("/")} templates.` : ""} Made in USA, free US shipping.`;
  }
  if (p.format === "integrated") return `${p.name}: label and paper receipt on one 8.5x11 sheet for laser and inkjet printers. Made in USA, free US shipping.`;
  const pr = printers(p);
  return `${size} ${kind(p)} labels${p.coreIn ? ` on ${p.coreIn}" cores` : " in fanfold stacks"}, ${count(p.labelsPerUnit)} per case.${pr.length ? ` Fit ${list(pr.slice(0, 3))} printers.` : ""} Made in USA, free US shipping.`;
}

/** Questions shoppers ask about a label, answered from the product's own specs. Admin-written FAQs replace these. */
export function productFaqs(p: Product, opts: { returnsDays: number; freeShipping: boolean }): { q: string; a: string }[] {
  if (p.faqs?.length) return p.faqs;
  const size = sizeText(p);
  const out: { q: string; a: string }[] = [];
  const ship = opts.freeShipping ? "Shipping is free on every US order." : "";
  if (p.format === "roll" || p.format === "fanfold") {
    out.push(
      p.material === "direct-thermal"
        ? { q: `Do these ${size} labels need a ribbon?`, a: "No. Direct thermal labels darken where the print head heats them, so no ribbon, ink or toner is needed. They are the standard choice for shipping labels." }
        : { q: `Do these ${size} labels need a ribbon?`, a: "Yes. Thermal transfer labels are printed through a ribbon (wax or wax/resin), so your printer needs thermal transfer mode. The print resists heat, sunlight and rubbing far better than direct thermal." },
    );
    const pr = printers(p);
    const core = p.coreIn === 3
      ? "They are wound on 3-inch cores, which fit industrial printers such as the Zebra ZT and 105SL series, not small desktop printers."
      : p.coreIn === 1
        ? "They are wound on 1-inch cores, which fit desktop thermal printers."
        : "Fanfold stacks feed from behind or below the printer, so they work with any desktop thermal printer that takes 4-inch-wide labels, with no spindle or core size to worry about.";
    out.push({ q: "Which printers do these labels work with?", a: `${pr.length ? `They work with ${list(pr)} thermal printers. ` : ""}${core}` });
    const perRoll = spec(p, "Labels per roll"), rolls = spec(p, "Rolls per case"), perStack = spec(p, "Labels per stack");
    out.push({
      q: "How many labels come in a case?",
      a: `Each case has ${count(p.labelsPerUnit)} labels${perRoll && rolls && toInt(perRoll) * toInt(rolls) === p.labelsPerUnit ? ` (${rolls} rolls of ${perRoll})` : perStack ? ` in stacks of ${perStack}` : ""}. Larger orders and full pallets get a lower price per label.`,
    });
    const perf = spec(p, "Perforated");
    if (perf) out.push({ q: "Are the labels perforated?", a: /^no/i.test(perf) ? "No. These labels have no perforation between them, which suits printers with a cutter or peeler." : "Yes, there is a perforation between each label so they tear off cleanly." });
    out.push(
      p.material === "direct-thermal"
        ? { q: "How long does the print last?", a: "Direct thermal print stays readable for many months when the labels are kept away from heat, direct sunlight and solvents, which is ideal for shipping. For labels that must last years, choose thermal transfer." }
        : { q: "How long does the print last?", a: "Thermal transfer print lasts for years and holds up to heat, light and handling, so it is a good choice for inventory, asset and barcode labels." },
    );
  } else if (p.format === "sheet") {
    out.push({ q: "Do these sheet labels work in inkjet and laser printers?", a: `Yes. Each 8.5" x 11" sheet has ${p.labelsPerSheet} ${size} label${p.labelsPerSheet === 1 ? "" : "s"} and works in any standard laser or inkjet printer.` });
    const t = templates(p);
    if (t.length) out.push({ q: "Which label templates match this sheet?", a: `The layout matches templates ${list(t)}, so you can use those templates in Word, Google Docs or your label software. We do not sell Avery-branded labels.` });
    out.push({ q: "What adhesive do these labels use?", a: "A general-purpose permanent adhesive that sticks to cardboard, paper, envelopes, plastic mailers and most packaging." });
  } else if (p.format === "integrated") {
    out.push({ q: "What is an integrated shipping label?", a: "It is one 8.5\" x 11\" sheet with a peel-off shipping label and a plain paper section for the receipt or packing slip, so you print both in one pass." });
    out.push({ q: "Which printers can I use?", a: "Any standard laser or inkjet printer. Print your label from the shipping site as a full page and the label lands on the sticky section." });
  }
  out.push({ q: "Where are these labels made?", a: `They are made in our factory in Charlotte, North Carolina, USA, and ship from there. ${ship}`.trim() });
  out.push({ q: "Can I return them?", a: `Yes, unused labels can be returned within ${opts.returnsDays} days.` });
  return out;
}
