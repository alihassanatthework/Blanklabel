/** Search titles, descriptions and the buying-guide copy shown under each category's products. Keyed by category id. */
export interface CategorySeo {
  title: string;
  description: string;
  guideTitle: string;
  guide: string[];
  faqs: { q: string; a: string }[];
}

const MADE = "Every label is made in our Charlotte, NC factory and ships free anywhere in the US.";

export const CATEGORY_SEO: Record<string, CategorySeo> = {
  fanfold: {
    title: "Fanfold Labels for Thermal Printers",
    description: "Fanfold thermal labels in 4x6, 4x8 and more. Z-folded stacks for Zebra, Rollo and desktop printers. Made in USA, free US shipping.",
    guideTitle: "Why choose fanfold labels?",
    guide: [
      "Fanfold labels come in z-folded stacks instead of rolls. The stack sits behind or under the printer and feeds continuously, so you load thousands of labels at once and change media far less often than with small rolls.",
      "Because there is no core or spindle, fanfold stacks work with almost any 4-inch desktop thermal printer, including Zebra, Rollo, Eltron and MUNBYN models. Choose direct thermal for shipping labels with no ribbon, or thermal transfer when the print must last for years.",
      MADE,
    ],
    faqs: [
      { q: "What are fanfold labels?", a: "Labels joined in one long strip and folded back and forth into a stack, with a perforation between each label. They feed into the printer from a stack rather than from a roll." },
      { q: "Do fanfold labels fit my Zebra or Rollo printer?", a: "Yes. Fanfold stacks feed through the rear slot of Zebra desktop printers such as the ZP450, ZP505 and GK420d, and from under or behind Rollo and other 4-inch thermal printers." },
    ],
  },
  "direct-thermal-fanfold": {
    title: "4x6 Direct Thermal Fanfold Labels",
    description: "Direct thermal fanfold labels for shipping: 4x6, 4x6.5, 4x8 and more. No ribbon needed. Fits Zebra and Rollo. Made in USA, free shipping.",
    guideTitle: "Direct thermal fanfold labels for shipping",
    guide: [
      "Direct thermal fanfold is the standard way high-volume shippers print UPS, FedEx, USPS and Amazon labels. The printer heats the label face to make the image, so there is no ribbon, ink or toner to buy.",
      "Our 4x6 fanfold stacks hold thousands of perforated labels per case and feed straight from the box. Larger 4x6.5 and 4x8 sizes leave room for packing details and carrier logos.",
      MADE,
    ],
    faqs: [
      { q: "Are direct thermal fanfold labels good for shipping labels?", a: "Yes. They are the most common shipping label format because they print fast, need no ribbon and cost less per label than sheet or inkjet labels." },
      { q: "How many 4x6 fanfold labels are in a case?", a: "A case of 4x6 direct thermal fanfold labels holds 4,000 labels in two stacks of 2,000." },
    ],
  },
  "thermal-transfer-fanfold": {
    title: "Thermal Transfer Fanfold Labels",
    description: "Thermal transfer fanfold labels from 4x1 to 4x8 for ribbon printers. Long-lasting, heat-resistant print. Made in USA, free US shipping.",
    guideTitle: "When to use thermal transfer fanfold",
    guide: [
      "Thermal transfer labels are printed through a wax or wax/resin ribbon. The result resists heat, sunlight and handling, so barcodes stay scannable for years on inventory, warehouse and product labels.",
      "The fanfold format lets you run long jobs without changing rolls. Make sure your printer supports thermal transfer mode and has a ribbon loaded.",
      MADE,
    ],
    faqs: [
      { q: "What is the difference between direct thermal and thermal transfer?", a: "Direct thermal labels darken with heat and need no ribbon, which suits shipping. Thermal transfer labels are printed through a ribbon and last much longer, which suits inventory and product labels." },
    ],
  },
  rolls: {
    title: "Thermal Label Rolls, 1\" and 3\" Cores",
    description: "Direct thermal and thermal transfer label rolls on 1-inch and 3-inch cores, 2x1 to 4x12. For Zebra, Rollo and Eltron. Made in USA.",
    guideTitle: "Choosing the right label roll",
    guide: [
      "Label rolls come on a 1-inch or a 3-inch core. 1-inch cores fit desktop printers such as Zebra GK and ZD models, Rollo and Eltron. 3-inch cores hold more labels per roll and fit industrial printers such as Zebra ZT and 105SL models.",
      "Pick direct thermal for shipping and short-life labels with no ribbon, or thermal transfer for durable barcode, inventory and product labels.",
      MADE,
    ],
    faqs: [
      { q: "How do I know which core size I need?", a: "Measure the hole in the middle of your current roll. About 1 inch means a 1\" core (desktop printers); about 3 inches means a 3\" core (industrial printers)." },
    ],
  },
  "direct-thermal-rolls": {
    title: "Direct Thermal Labels on Rolls",
    description: "Direct thermal label rolls: 4x6 shipping, 2x1 and 2.25x1.25 barcode labels on 1\" and 3\" cores. No ribbon. Made in USA, free shipping.",
    guideTitle: "Direct thermal rolls for shipping and barcodes",
    guide: [
      "Direct thermal rolls print without a ribbon, which keeps the printer simple and the cost per label low. They cover everything from 4x6 shipping labels to small 2x1 and 2.25x1.25 barcode and price labels.",
      "Choose 1-inch cores for desktop printers like Zebra, Rollo and Eltron, or 3-inch cores for industrial printers that hold larger rolls.",
      MADE,
    ],
    faqs: [
      { q: "Which size is best for barcode labels?", a: "2x1 and 2.25x1.25 are the most common sizes for barcode, SKU and price labels. 4x6 is the standard shipping label size." },
      { q: "Do direct thermal labels fade?", a: "Direct thermal print can fade with long exposure to heat or sunlight. It lasts well for shipping and short-term labels; use thermal transfer for labels that must last years." },
    ],
  },
  "thermal-transfer-rolls": {
    title: "Thermal Transfer Labels on 3\" Cores",
    description: "Thermal transfer label rolls on 3\" cores, 2x1 to 4x10, for Zebra industrial printers. Durable barcode and inventory labels. Made in USA.",
    guideTitle: "Durable labels for barcodes and inventory",
    guide: [
      "Thermal transfer labels are printed through a ribbon, giving sharp barcodes that resist heat, light and abrasion. They are the right choice for warehouse locations, assets, inventory and product labels.",
      "These rolls are wound on 3-inch cores for industrial printers such as the Zebra ZT and 105SL series. A no-perf 4x6 option suits printers with a cutter.",
      MADE,
    ],
    faqs: [
      { q: "Which ribbon should I use?", a: "Wax ribbons work for most paper thermal transfer labels. Use wax/resin when the labels will be handled a lot or exposed to moisture." },
    ],
  },
  "integrated-shipping-labels": {
    title: "Integrated Shipping Labels with Receipt",
    description: "Integrated labels with a paper receipt for eBay/PayPal, USPS Click-N-Ship and FedEx/UPS. Laser and inkjet. Made in USA, free shipping.",
    guideTitle: "Shipping label and packing slip on one sheet",
    guide: [
      "Integrated shipping labels put a peel-off label and a plain paper receipt on the same 8.5\" x 11\" sheet. Print your postage page once and you get the label for the box and the receipt or packing slip for the customer.",
      "We make layouts for eBay and PayPal shipping, USPS Click-N-Ship and FedEx/UPS. They run in any standard laser or inkjet printer.",
      MADE,
    ],
    faqs: [
      { q: "Which integrated label do I need for USPS Click-N-Ship?", a: "Use our USPS Click-N-Ship labels with paper receipts. The label section lines up with the Click-N-Ship print layout." },
    ],
  },
  "sheet-labels": {
    title: "Blank Sheet Labels for Laser & Inkjet",
    description: "Blank 8.5x11 sheet labels: 1 to 108 per sheet, shipping, address, round and CD/DVD labels. Avery template compatible. Made in USA.",
    guideTitle: "Sheet labels for every job",
    guide: [
      "Our 8.5\" x 11\" sheet labels run in any laser or inkjet printer. Choose full-sheet and half-sheet shipping labels, 30-per-sheet address labels, round labels from 3/4\" to 2\", and full-face CD and DVD labels.",
      "Most layouts match common Avery templates (such as 5160, 5163, 5164 and 5126), so you can keep using the templates you already have in Word, Google Docs or your label software.",
      MADE,
    ],
    faqs: [
      { q: "Can I use Avery templates with these labels?", a: "Yes. Each product lists the Avery template numbers with the same layout. BlankLabels.com does not sell Avery-branded labels." },
      { q: "Do sheet labels work in an inkjet printer?", a: "Yes, every sheet label we make works in both inkjet and laser printers." },
    ],
  },
};
