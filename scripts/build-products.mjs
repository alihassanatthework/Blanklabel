// Generates data/products.json from a compact source table.
// Prices marked isDemoPrice (ASSUMPTION A2); unobserved products marked assumed.
import { writeFileSync } from "node:fs";

// Each tier is one purchasable option, as on the live WooCommerce store ("Sheet Quantity: 500 Sheets").
// minQty = base units in the option; unitPrice x minQty = the option's exact price.
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const T = (unit, plural, steps, base, mults, lastLabel) =>
  steps.map((q, i) => ({
    minQty: q,
    unitPrice: Math.round(base * mults[i] * 100) / 100,
    label: `${q} ${cap(q === 1 ? unit : plural)}${i === steps.length - 1 && lastLabel ? ` ${lastLabel}` : ""}`,
  }));

/** Options with exact option prices: [[units, price, label?], ...]. */
const O = (unit, plural, rows) =>
  rows.map(([q, price, label]) => ({
    minQty: q,
    unitPrice: price / q,
    label: label ?? `${q.toLocaleString("en-US")} ${cap(q === 1 ? unit : plural)}`,
  }));

// Live store "Sheet Quantity" options and prices for eBay / PayPal Labels (verified December 2026).
const LIVE_SHEET_PRICES = [
  [25, 12.97], [50, 15.12], [100, 21.63], [250, 35.7], [500, 62.74], [1000, 102.74], [2000, 194.67], [6000, 540.75],
];
/** Sheet products: the live option set; `scale` adjusts assumed prices for other sheet layouts. */
const SHEETS = (scale = 1) => O("sheet", "sheets", LIVE_SHEET_PRICES.map(([q, price]) => [q, Math.round(price * scale * 100) / 100]));

const M = [1, 0.9, 0.825, 0.75];
const thermal4x6 = ["rollo", "zebra", "eltron", "munbyn", "brother"];
const thermal4x6Rolls = ["rollo", "zebra", "eltron", "munbyn", "dymo-4xl", "brother"];
const smallRolls1in = ["zebra", "eltron", "rollo"];
const tt = ["zebra", "eltron"];
const tt3in = ["zebra"];
const laser = ["laser-inkjet"];
const usaFeature = "Made in Charlotte, NC";

const p = [
  {
    id: "p-int-pp", sku: "BL-INT-PP", verifiedPrice: true, slug: "ebay-paypal-labels-with-paper-receipts",
    name: "eBay / PayPal Labels with Paper Receipts", shortName: "eBay/PayPal Integrated",
    categoryId: "integrated-shipping-labels", format: "integrated", material: "laser-inkjet",
    widthIn: 8.5, lengthIn: 11, coreIn: null, labelsPerUnit: 1, unitName: "sheet", labelsPerSheet: 1,
    printers: laser, tiers: SHEETS(), uses: ["shipping"],
    description: "Integrated 8.5 x 11 sheets with a peel-off shipping label and a paper receipt on the same page. Laid out for eBay and PayPal shipping label printing, so the label and packing slip print in one pass on any laser or inkjet printer.",
    features: ["Label and receipt on one sheet", "Laid out for eBay / PayPal label printing", "Works in laser and inkjet printers", "High-tack permanent adhesive", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Label size": "4.50 x 7.50 in", "Sheet size": "8.5 x 11 in", "Labels & paper receipts per sheet": "1", Type: "Self-adhesive with paper receipt", "Compatible software": "PayPal, eBay, ShipStation", Adhesive: "Permanent" },
    badges: ["made-in-usa", "best-seller"], bestSeller: true, bestSellerGroup: "shipping", rating: 4.8, reviewCount: 204,
    assumed: false, relatedIds: ["p-int-fe", "p-int-cns", "p-sl-2h"], sortRank: 4, createdAt: "2024-03-02",
  },
  {
    id: "p-int-fe", sku: "BL-INT-FE", slug: "universal-shipping-labels-for-fedex-ups-with-paper-receipts",
    name: "Universal Shipping Labels for FedEx / UPS with Paper Receipts", shortName: "FedEx/UPS Integrated",
    categoryId: "integrated-shipping-labels", format: "integrated", material: "laser-inkjet",
    widthIn: 8.5, lengthIn: 11, coreIn: null, labelsPerUnit: 1, unitName: "sheet", labelsPerSheet: 1,
    printers: laser, tiers: SHEETS(), uses: ["shipping"],
    description: "Universal integrated sheets for FedEx and UPS shipping labels with a paper receipt section for invoices or packing notes. Prints on standard laser and inkjet printers.",
    features: ["Label and receipt on one sheet", "Laid out for FedEx and UPS labels", "Works in laser and inkjet printers", "Easy-release liner", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Sheet size": "8.5 x 11 in", "Labels per sheet": "1 label + receipt", Adhesive: "Permanent" },
    badges: ["made-in-usa"], bestSeller: false, rating: 4.7, reviewCount: 96,
    assumed: false, relatedIds: ["p-int-pp", "p-int-cns"], sortRank: 9, createdAt: "2024-03-02",
  },
  {
    id: "p-int-cns", sku: "BL-INT-CNS", slug: "usps-click-n-ship-labels-with-paper-receipts",
    name: "USPS Click-N-Ship Labels with Paper Receipts", shortName: "USPS Click-N-Ship Integrated",
    categoryId: "integrated-shipping-labels", format: "integrated", material: "laser-inkjet",
    widthIn: 8.5, lengthIn: 11, coreIn: null, labelsPerUnit: 1, unitName: "sheet", labelsPerSheet: 1,
    printers: laser, tiers: SHEETS(), uses: ["shipping"],
    description: "Integrated sheets laid out for USPS Click-N-Ship: the shipping label peels off and the receipt stays with your records. For laser and inkjet printers.",
    features: ["Label and receipt on one sheet", "Laid out for USPS Click-N-Ship", "Works in laser and inkjet printers", "High-tack permanent adhesive", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Sheet size": "8.5 x 11 in", "Labels per sheet": "1 label + receipt", Adhesive: "Permanent" },
    badges: ["made-in-usa"], bestSeller: false, rating: 4.7, reviewCount: 88,
    assumed: false, relatedIds: ["p-int-pp", "p-int-fe"], sortRank: 10, createdAt: "2024-03-02",
  },
  {
    id: "p-sl-1v", sku: "BL-SL-1V", slug: "1-label-per-sheet-with-single-vertical-back-cut-8-50-x-11-00",
    name: "1 Label Per Sheet with Single Vertical Back Cut - 8.50 x 11.00", shortName: "Full Sheet 8.5x11",
    categoryId: "sheet-labels", format: "sheet", material: "laser-inkjet",
    widthIn: 8.5, lengthIn: 11, coreIn: null, labelsPerUnit: 1, unitName: "sheet", labelsPerSheet: 1,
    printers: laser, tiers: SHEETS(), uses: ["shipping", "address"],
    description: "Full-sheet 8.5 x 11 labels with a single vertical back cut for easy peeling. Print anything from shipping labels to signage on laser or inkjet printers.",
    features: ["Full 8.5 x 11 label surface", "Single vertical back cut for easy peel", "Works in laser and inkjet printers", "Bright white face stock", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Label size": "8.5 x 11 in", "Labels per sheet": "1", "Back cut": "Single vertical" },
    badges: ["made-in-usa"], bestSeller: false, rating: 4.6, reviewCount: 57,
    assumed: false, relatedIds: ["p-sl-2h", "p-sl-6fba", "p-sl-30"], sortRank: 12, createdAt: "2023-11-10",
  },
  {
    id: "p-dtr-1-20010", sku: "BL-DTR-1-20010", slug: "2-x-1-direct-thermal-labels-on-1-cores-32-rolls-in-case",
    name: "2 x 1 Direct Thermal Labels on 1 inch Cores (32 Rolls in Case)", shortName: "2x1 DT Rolls (case of 32)",
    categoryId: "direct-thermal-rolls", format: "roll", material: "direct-thermal",
    widthIn: 2, lengthIn: 1, coreIn: 1, labelsPerUnit: 44000, unitName: "case", rollsPerCase: 32,
    printers: smallRolls1in, verifiedPrice: true,
    tiers: O("case", "cases", [[1, 173.04], [2, 324.45], [30, 5137.13, "30 Cases on a Pallet"], [60, 9733.5, "60 Cases on a Pallet"]]), uses: ["barcode"],
    description: "A case of 32 rolls of 2 x 1 direct thermal labels on 1-inch cores - the go-to size for barcodes, SKUs and product labels on desktop thermal printers. No ribbon required.",
    features: ["No ribbon or ink needed", "1-inch core fits desktop printers", "1,375 labels per roll, 32 rolls per case", "Bright white direct thermal face paper", usaFeature],
    specs: { Material: "Direct thermal paper", "Label size": "2 x 1 in", Core: "1 in", "Labels per roll": "1,375", "Rolls per case": "32", Adhesive: "Permanent", Perforated: "Yes" },
    badges: ["made-in-usa", "best-seller", "bulk-save"], bestSeller: true, bestSellerGroup: "barcode", rating: 4.8, reviewCount: 141,
    assumed: false, relatedIds: ["p-dtr-1-225125", "p-ttr-3-20010"], sortRank: 5, createdAt: "2023-06-15",
  },
  {
    id: "p-ttr-3-20010", sku: "BL-TTR-3-20010", slug: "2-x-1-thermal-transfer-labels-on-3-cores",
    name: "2 x 1 Thermal Transfer Labels on 3 inch Cores", shortName: "2x1 TT Rolls (case)",
    categoryId: "thermal-transfer-rolls", format: "roll", material: "thermal-transfer",
    widthIn: 2, lengthIn: 1, coreIn: 3, labelsPerUnit: 22000, unitName: "case", rollsPerCase: 4,
    printers: tt3in, tiers: T("case", "cases", [1, 2, 4, 8], 86.52, [1, 0.94, 0.89, 0.84]), uses: ["barcode"],
    description: "2 x 1 thermal transfer labels on 3-inch cores for industrial ribbon printers. Ribbon-printed barcodes stay sharp and readable for inventory and long-life use.",
    features: ["Long-lasting ribbon-printed images", "3-inch core for industrial printers", "5,500 labels per roll, 4 rolls per case", "Heat and abrasion resistant", usaFeature],
    specs: { Material: "Thermal transfer paper", "Label size": "2 x 1 in", Core: "3 in", "Labels per roll": "5,500", "Rolls per case": "4", Adhesive: "Permanent", "Ribbon required": "Yes (wax or wax/resin)" },
    badges: ["made-in-usa", "bulk-save"], bestSeller: false, rating: 4.7, reviewCount: 64,
    assumed: false, relatedIds: ["p-ttr-3-4030", "p-dtr-1-20010"], sortRank: 11, createdAt: "2023-06-15",
  },
  {
    id: "p-dtf-4060-500", sku: "BL-DTF-4060-500", slug: "4x6-direct-thermal-fanfold-labels-500",
    name: "4 x 6 Direct Thermal Fanfold Labels - 500 per Stack", shortName: "4x6 DT Fanfold (500)",
    categoryId: "direct-thermal-fanfold", format: "fanfold", material: "direct-thermal",
    widthIn: 4, lengthIn: 6, coreIn: null, labelsPerUnit: 500, unitName: "stack",
    printers: thermal4x6,
    tiers: [
      { minQty: 1, unitPrice: 19.95, label: "1 Stack" },
      { minQty: 4, unitPrice: 17.95, label: "4 Stacks" },
      { minQty: 12, unitPrice: 16.45, label: "12 Stacks" },
      { minQty: 24, unitPrice: 14.95, label: "24 Stacks (Case)" },
    ],
    uses: ["shipping"],
    description: "Bright white direct thermal labels with perforations between labels, z-folded into a 500-label stack that feeds continuously behind your printer. The standard 4 x 6 shipping label for Rollo, Zebra and other thermal printers.",
    features: ["No ribbon or ink needed", "Perforated for clean tear-off", "High-tack permanent adhesive", usaFeature],
    specs: { Material: "Direct thermal paper", "Label size": "4 x 6 in", "Labels per stack": "500", Adhesive: "Permanent", Perforated: "Yes" },
    badges: ["made-in-usa", "best-seller"], bestSeller: true, bestSellerGroup: "shipping", rating: 4.8, reviewCount: 312,
    assumed: true, relatedIds: ["p-dtf-4060-2000", "p-dtr-1-4060"], sortRank: 1, createdAt: "2024-01-20",
  },
  {
    id: "p-dtf-4060-2000", sku: "BL-DTF-4060-2000", slug: "4x6-direct-thermal-fanfold-labels-2000",
    name: "4 x 6 Direct Thermal Fanfold Labels - 2,000 per Stack", shortName: "4x6 DT Fanfold (2,000)",
    categoryId: "direct-thermal-fanfold", format: "fanfold", material: "direct-thermal",
    widthIn: 4, lengthIn: 6, coreIn: null, labelsPerUnit: 2000, unitName: "stack",
    printers: thermal4x6, tiers: T("stack", "stacks", [1, 4, 8, 16], 64.95, M, "(Case)"), uses: ["shipping"],
    description: "A 2,000-label fanfold stack of 4 x 6 direct thermal shipping labels for high-volume shippers - fewer reloads, same clean perforated tear-off.",
    features: ["No ribbon or ink needed", "2,000 labels per stack - fewer reloads", "High-tack permanent adhesive", "Easy-release liner", usaFeature],
    specs: { Material: "Direct thermal paper", "Label size": "4 x 6 in", "Labels per stack": "2,000", Adhesive: "Permanent", Perforated: "Yes" },
    badges: ["made-in-usa", "best-seller", "bulk-save"], bestSeller: true, bestSellerGroup: "shipping", rating: 4.9, reviewCount: 187,
    assumed: true, relatedIds: ["p-dtf-4060-500", "p-dtr-3-4060"], sortRank: 2, createdAt: "2024-05-08",
  },
  {
    id: "p-ttf-4060-1000", sku: "BL-TTF-4060-1000", slug: "4x6-thermal-transfer-fanfold-labels-1000",
    name: "4 x 6 Thermal Transfer Fanfold Labels - 1,000 per Stack", shortName: "4x6 TT Fanfold (1,000)",
    categoryId: "thermal-transfer-fanfold", format: "fanfold", material: "thermal-transfer",
    widthIn: 4, lengthIn: 6, coreIn: null, labelsPerUnit: 1000, unitName: "stack",
    printers: tt, tiers: T("stack", "stacks", [1, 4, 12, 24], 49.95, M, "(Case)"), uses: ["shipping", "barcode"],
    description: "Ribbon-printed 4 x 6 thermal transfer labels in a 1,000-label fanfold stack. Longer-lasting and heat-resistant - ideal for pallet, carton and warehouse labels.",
    features: ["Long-lasting ribbon-printed images", "Heat-resistant face stock", "Perforated for clean tear-off", "High-tack permanent adhesive", usaFeature],
    specs: { Material: "Thermal transfer paper", "Label size": "4 x 6 in", "Labels per stack": "1,000", Adhesive: "Permanent", Perforated: "Yes", "Ribbon required": "Yes (wax or wax/resin)" },
    badges: ["made-in-usa"], bestSeller: false, rating: 4.7, reviewCount: 49,
    assumed: true, relatedIds: ["p-ttr-3-4030", "p-dtf-4060-500"], sortRank: 13, createdAt: "2024-07-01",
  },
  {
    id: "p-dtr-1-4060", sku: "BL-DTR-1-4060", slug: "4x6-direct-thermal-labels-1-inch-cores-250",
    name: "4 x 6 Direct Thermal Labels on 1 inch Cores - 250 per Roll", shortName: "4x6 DT Roll 1in (250)",
    categoryId: "direct-thermal-rolls", format: "roll", material: "direct-thermal",
    widthIn: 4, lengthIn: 6, coreIn: 1, labelsPerUnit: 250, unitName: "roll",
    printers: thermal4x6Rolls, tiers: T("roll", "rolls", [1, 4, 12, 24], 9.95, M, "(Case)"), uses: ["shipping"],
    description: "4 x 6 direct thermal shipping labels on a 1-inch core, sized for desktop printers with a roll spindle - including Dymo 4XL, Rollo, Zebra and MUNBYN.",
    features: ["No ribbon or ink needed", "1-inch core fits desktop printers", "Perforated between labels", "Bright white direct thermal face paper", usaFeature],
    specs: { Material: "Direct thermal paper", "Label size": "4 x 6 in", Core: "1 in", "Labels per roll": "250", Adhesive: "Permanent", Perforated: "Yes" },
    badges: ["made-in-usa", "best-seller"], bestSeller: true, bestSellerGroup: "shipping", rating: 4.8, reviewCount: 233,
    assumed: true, relatedIds: ["p-dtf-4060-500", "p-dtr-3-4060"], sortRank: 3, createdAt: "2024-02-12",
  },
  {
    id: "p-dtr-3-4060", sku: "BL-DTR-3-4060", slug: "4x6-direct-thermal-labels-3-inch-cores-1000",
    name: "4 x 6 Direct Thermal Labels on 3 inch Cores - 1,000 per Roll", shortName: "4x6 DT Roll 3in (1,000)",
    categoryId: "direct-thermal-rolls", format: "roll", material: "direct-thermal",
    widthIn: 4, lengthIn: 6, coreIn: 3, labelsPerUnit: 1000, unitName: "roll",
    printers: ["zebra"], tiers: T("roll", "rolls", [1, 4, 12, 24], 29.95, M, "(Case)"), uses: ["shipping"],
    description: "1,000 4 x 6 direct thermal labels per roll on a 3-inch core for Zebra industrial printers in warehouses and fulfilment centres.",
    features: ["No ribbon or ink needed", "3-inch core for industrial printers", "1,000 labels per roll", "High-tack permanent adhesive", usaFeature],
    specs: { Material: "Direct thermal paper", "Label size": "4 x 6 in", Core: "3 in", "Labels per roll": "1,000", Adhesive: "Permanent", Perforated: "Yes" },
    badges: ["made-in-usa", "bulk-save"], bestSeller: false, rating: 4.8, reviewCount: 72,
    assumed: true, relatedIds: ["p-dtf-4060-2000", "p-dtr-1-4060"], sortRank: 7, createdAt: "2024-04-18",
  },
  {
    id: "p-dtr-1-225125", sku: "BL-DTR-1-225125", slug: "2-25x1-25-direct-thermal-labels-1-inch-cores",
    name: "2.25 x 1.25 Direct Thermal Labels on 1 inch Cores", shortName: "2.25x1.25 DT Roll (1,000)",
    categoryId: "direct-thermal-rolls", format: "roll", material: "direct-thermal",
    widthIn: 2.25, lengthIn: 1.25, coreIn: 1, labelsPerUnit: 1000, unitName: "roll",
    printers: smallRolls1in, tiers: T("roll", "rolls", [1, 4, 12, 24], 8.95, M, "(Case)"), uses: ["barcode"],
    description: "2.25 x 1.25 direct thermal labels on 1-inch cores - a popular size for barcodes, price tags and FNSKU labels on desktop thermal printers.",
    features: ["No ribbon or ink needed", "1-inch core fits desktop printers", "1,000 labels per roll", "Perforated between labels", usaFeature],
    specs: { Material: "Direct thermal paper", "Label size": "2.25 x 1.25 in", Core: "1 in", "Labels per roll": "1,000", Adhesive: "Permanent", Perforated: "Yes" },
    badges: ["made-in-usa", "best-seller"], bestSeller: true, bestSellerGroup: "barcode", rating: 4.7, reviewCount: 118,
    assumed: true, relatedIds: ["p-dtr-1-20010", "p-ttr-3-4030"], sortRank: 6, createdAt: "2024-06-03",
  },
  {
    id: "p-ttr-3-4030", sku: "BL-TTR-3-4030", slug: "4x3-thermal-transfer-labels-3-inch-cores",
    name: "4 x 3 Thermal Transfer Labels on 3 inch Cores", shortName: "4x3 TT Roll (1,000)",
    categoryId: "thermal-transfer-rolls", format: "roll", material: "thermal-transfer",
    widthIn: 4, lengthIn: 3, coreIn: 3, labelsPerUnit: 1000, unitName: "roll",
    printers: tt3in, tiers: T("roll", "rolls", [1, 4, 12, 24], 34.95, M, "(Case)"), uses: ["barcode"],
    description: "4 x 3 thermal transfer labels on 3-inch cores for product, carton and inventory labels that need to last. For ribbon-equipped industrial printers.",
    features: ["Long-lasting ribbon-printed images", "3-inch core for industrial printers", "1,000 labels per roll", "Heat and abrasion resistant", usaFeature],
    specs: { Material: "Thermal transfer paper", "Label size": "4 x 3 in", Core: "3 in", "Labels per roll": "1,000", Adhesive: "Permanent", "Ribbon required": "Yes (wax or wax/resin)" },
    badges: ["made-in-usa", "new"], bestSeller: false, rating: 4.6, reviewCount: 23,
    assumed: true, relatedIds: ["p-ttr-3-20010", "p-ttf-4060-1000"], sortRank: 15, createdAt: "2025-09-01",
  },
  {
    id: "p-sl-30", sku: "BL-SL-30", slug: "2-625x1-address-labels-30-per-sheet",
    name: "2.625 x 1 Address Labels - 30 per Sheet", shortName: "Address Labels 30/sheet",
    categoryId: "sheet-labels", format: "sheet", material: "laser-inkjet",
    widthIn: 2.625, lengthIn: 1, coreIn: null, labelsPerUnit: 30, unitName: "sheet", labelsPerSheet: 30,
    printers: laser, tiers: SHEETS(), uses: ["address"],
    description: "Standard 30-up 2.625 x 1 address labels on 8.5 x 11 sheets - compatible with the most common address label templates in Word and Google Docs.",
    features: ["30 labels per sheet", "Matches common 30-up templates", "Works in laser and inkjet printers", "Bright white face stock", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Label size": "2.625 x 1 in", "Labels per sheet": "30", Adhesive: "Permanent" },
    badges: ["made-in-usa", "best-seller"], bestSeller: true, bestSellerGroup: "sheets", rating: 4.7, reviewCount: 76,
    assumed: true, relatedIds: ["p-sl-6fba", "p-sl-1v"], sortRank: 8, createdAt: "2024-08-20",
  },
  {
    id: "p-sl-6fba", sku: "BL-SL-6FBA", slug: "4x3-33-labels-6-per-sheet-fba",
    name: "4 x 3.33 Labels - 6 per Sheet (FBA template)", shortName: "FBA Labels 6/sheet",
    categoryId: "sheet-labels", format: "sheet", material: "laser-inkjet",
    widthIn: 4, lengthIn: 3.33, coreIn: null, labelsPerUnit: 6, unitName: "sheet", labelsPerSheet: 6,
    printers: laser, tiers: SHEETS(1.231303), uses: ["shipping", "barcode"],
    description: "Six 4 x 3.33 labels per 8.5 x 11 sheet - the Amazon FBA box-label layout. Print carton IDs and shipment labels straight from Seller Central.",
    features: ["6 labels per sheet", "Amazon FBA carton label layout", "Works in laser and inkjet printers", "High-tack permanent adhesive", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Label size": "4 x 3.33 in", "Labels per sheet": "6", Adhesive: "Permanent" },
    badges: ["made-in-usa", "best-seller"], bestSeller: true, bestSellerGroup: "sheets", rating: 4.8, reviewCount: 94,
    assumed: true, relatedIds: ["p-sl-30", "p-sl-2h"], sortRank: 6.5, createdAt: "2024-09-14",
  },
  {
    id: "p-sl-2h", sku: "BL-SL-2H", slug: "8-5x5-5-half-sheet-shipping-labels-2-per-sheet",
    name: "8.5 x 5.5 Half-Sheet Shipping Labels - 2 per Sheet", shortName: "Half-Sheet 2/sheet",
    categoryId: "sheet-labels", format: "sheet", material: "laser-inkjet",
    widthIn: 8.5, lengthIn: 5.5, coreIn: null, labelsPerUnit: 2, unitName: "sheet", labelsPerSheet: 2,
    printers: laser, tiers: SHEETS(1.154202), uses: ["shipping"],
    description: "Two 8.5 x 5.5 half-sheet shipping labels per sheet - print two shipping labels at once on any office laser or inkjet printer.",
    features: ["2 labels per sheet", "Print two shipping labels per page", "Works in laser and inkjet printers", "Easy-release liner", usaFeature],
    specs: { Material: "Laser/inkjet label paper", "Label size": "8.5 x 5.5 in", "Labels per sheet": "2", Adhesive: "Permanent" },
    badges: ["made-in-usa", "new"], bestSeller: false, rating: 4.6, reviewCount: 31,
    assumed: true, relatedIds: ["p-sl-1v", "p-int-pp"], sortRank: 14, createdAt: "2025-10-01",
  },
];

// The live store's option label for each kind of product ("Sheet Quantity", "Case Quantity", ...).
const OPTION_NAMES = { sheet: "Sheet Quantity", case: "Case Quantity", roll: "Roll Quantity", stack: "Stack Quantity" };
const out = p.map(({ verifiedPrice, ...x }) => ({ ...x, optionName: OPTION_NAMES[x.unitName], isDemoPrice: !verifiedPrice }));
writeFileSync(new URL("../data/products.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${out.length} products`);
