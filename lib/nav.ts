import type { PrinterId } from "@/types";

// Header navigation. Mirrors the live store's menu (Home, Shop, About, My account, Contact Us)
// so returning customers find things where they expect, plus the redesign's buying tools.
export const NAV_LINKS: { label: string; href: string; wideOnly?: boolean }[] = [
  { label: "Custom Labels", href: "/custom-labels" },
  // Shown from xl; below that it lives in the Shop menu (space).
  { label: "Bulk & Business", href: "/bulk", wideOnly: true },
];

/** Live store: About is a dropdown holding News and Materials & Colors. */
export const ABOUT_MENU = [
  { label: "About Us", href: "/about" },
  { label: "News", href: "/news" },
  { label: "Materials & Colors", href: "/materials-colors" },
];

export const CONTACT_LINK = { label: "Contact Us", href: "/contact" };

/** Live store: the My account menu lists Cart, Checkout, Wishlist and Compare. */
export const ACCOUNT_LINKS = [
  { label: "Cart", href: "/cart" },
  { label: "Checkout", href: "/checkout" },
  { label: "Wishlist", href: "/wishlist" },
  { label: "Compare", href: "/compare" },
];

/** One-line descriptions for the Shop mega menu. */
export const MENU_TAGLINES: Record<string, string> = {
  "direct-thermal-fanfold": "No ribbon - 4x6 shipping labels",
  "thermal-transfer-fanfold": "Ribbon-printed, long-lasting",
  "direct-thermal-rolls": "Shipping & barcode, no ribbon",
  "thermal-transfer-rolls": "Durable inventory barcodes",
  "integrated-shipping-labels": "Label + paper receipt per sheet",
  "sheet-labels": "Laser & inkjet 8.5 x 11 sheets",
};

export const PRINTER_MENU: { id: PrinterId; label: string }[] = [
  { id: "rollo", label: "Rollo" },
  { id: "zebra", label: "Zebra" },
  { id: "eltron", label: "Eltron" },
  { id: "munbyn", label: "MUNBYN" },
  { id: "dymo-4xl", label: "Dymo 4XL" },
  { id: "brother", label: "Brother" },
  { id: "laser-inkjet", label: "Laser/Inkjet" },
];

// Footer columns follow the live store: Company / Shop / Contact (same links, same names).
export const FOOTER_COMPANY = [
  { label: "About", href: "/about" },
  { label: "Materials & Colors", href: "/materials-colors" },
  { label: "News", href: "/news" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
  { label: "Custom Labels", href: "/custom-labels" },
  { label: "Bulk & Business", href: "/bulk" },
];

export const FOOTER_SHOP = [
  { label: "Login / Register", href: "/login" },
  { label: "My Account", href: "/account" },
  { label: "Cart", href: "/cart" },
  { label: "Returns and Refunds", href: "/returns" },
  { label: "Shipping and Deliveries", href: "/shipping" },
];
