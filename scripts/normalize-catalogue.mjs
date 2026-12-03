// Normalises data/products.json (as written by scripts/import_catalogue.py) to the storefront's option model.
// Run after every import:  node scripts/normalize-catalogue.mjs     (safe to re-run)
//
// - Each tier is one purchasable option, as on the live WooCommerce store: minQty = base units in the option,
//   unitPrice x minQty = the option's exact price.
// - Sheet products: the importer sells packs of 25 sheets; here the base unit is the sheet (stock, cart and orders
//   count sheets), so "500 Sheets" = 500 units.
// - Option names and labels use the live store's wording: "Sheet Quantity: 500 Sheets", "Case Quantity: 30 Cases on a Pallet".
// - Prices verified on the live store replace the importer's estimates for those products.
import { readFileSync, writeFileSync } from "node:fs";

const FILE = new URL("../data/products.json", import.meta.url);
const products = JSON.parse(readFileSync(FILE, "utf8"));

const OPTION_NAMES = { sheet: "Sheet Quantity", case: "Case Quantity", roll: "Roll Quantity", stack: "Stack Quantity" };

// Option prices read from blanklabels.com product pages (December 2026): units -> price.
const LIVE_PRICES = {
  "BL-INT-PP": { 25: 12.97, 50: 15.12, 100: 21.63, 250: 35.7, 500: 62.74, 1000: 102.74, 2000: 194.67, 6000: 540.75 },
  "BL-DTR-1-20010": { 1: 173.04, 2: 324.45, 30: 5137.13, 60: 9733.5 },
};

const title = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
const label = (l) =>
  title(
    l
      .replace(/^([\d,]+) cases \(1 pallet\)$/, "$1 cases on a pallet")
      .replace(/^([\d,]+) cases \((\d+) pallets\)$/, "$1 cases ($2 pallets)"),
  ).replace(/ On A /, " on a ");

let converted = 0;
for (const p of products) {
  if (p.unitName === "pack") {
    // Packs of 25 sheets -> sheets.
    const per = Number(p.specs?.["Sheets per pack"] ?? 25);
    p.tiers = p.tiers.map((t) => ({ ...t, minQty: t.minQty * per, unitPrice: t.unitPrice / per }));
    p.labelsPerUnit = p.labelsPerUnit / per;
    p.unitName = "sheet";
    converted++;
  }
  if (p.specs) {
    delete p.specs["Sheets per pack"];
    delete p.specs["Selling unit"];
    delete p.specs.SKU; // shown from p.sku
  }
  p.tiers = p.tiers.map((t) => ({ ...t, label: label(t.label) }));
  p.optionName = OPTION_NAMES[p.unitName] ?? "Quantity";

  const live = LIVE_PRICES[p.sku];
  if (live) {
    p.tiers = p.tiers.map((t) => (live[t.minQty] ? { ...t, unitPrice: live[t.minQty] / t.minQty } : t));
    if (p.tiers.every((t) => live[t.minQty])) p.isDemoPrice = false;
  }
}

writeFileSync(FILE, JSON.stringify(products, null, 2) + "\n");
console.log(`normalised ${products.length} products (${converted} converted from 25-sheet packs to sheets)`);
