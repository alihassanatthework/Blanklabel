// Builds data/products.json = live-store products (kept as they are: exact option prices) + the client's spreadsheet
// products (data/catalogue-import.json, converted to the option model: each tier = one purchasable option).
//   node scripts/merge-catalogue.mjs   (reads data/live-products.json, data/catalogue-import.json)
import { readFileSync, writeFileSync } from "node:fs";
const rd = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
const live = rd("live-products.json");
const sheet = rd("catalogue-import.json");
const cap = (s) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

const bySku = new Map(live.map((p) => [p.sku, p]));
const out = [...live];
for (const p of sheet) {
  const have = bySku.get(p.sku);
  if (have) {
    // Exact live prices win; the spreadsheet adds the full description.
    if (p.details && !have.details) have.details = p.details;
    continue;
  }
  const isPack = p.unitName === "pack";
  const k = isPack ? p.labelsPerUnit : 1; // sheets per pack
  const unitName = isPack ? "sheet" : p.unitName;
  out.push({
    ...p,
    unitName,
    labelsPerUnit: isPack ? p.labelsPerSheet : p.labelsPerUnit,
    optionName: `${cap(unitName)} Quantity`,
    tiers: p.tiers.map((t) => ({ minQty: t.minQty * k, unitPrice: Math.round((t.unitPrice / k) * 1e6) / 1e6, label: cap(t.label) })),
  });
}
out.forEach((p, i) => (p.sortRank = i + 1));
writeFileSync(new URL("../data/products.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`products: ${out.length} (live ${live.length}, from spreadsheet ${out.length - live.length})`);
