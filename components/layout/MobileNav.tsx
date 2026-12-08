"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, GitCompareArrows, Heart, Phone, ShoppingCart } from "lucide-react";
import { useEffect, useRef } from "react";
import { useCompare } from "@/lib/store/compare";
import { Accordion } from "@/components/ui/Accordion";
import { CategoryIcon } from "@/components/ui/icons";
import { PrinterLogo } from "@/components/ui/PrinterLogo";
import { Sheet } from "@/components/ui/Sheet";
import { categoryHref } from "@/lib/data/categories";
import { ABOUT_MENU, CONTACT_LINK, NAV_LINKS, PRINTER_MENU } from "@/lib/nav";
import { useHydrated, useUi } from "@/lib/store/ui";
import { useCatalog } from "./CatalogProvider";

/** < lg: right slide-in drawer (85% width). Same order and names as the desktop menu (and the live store). */
export function MobileNav() {
  const { navOpen, setNavOpen } = useUi();
  const { categories, site } = useCatalog();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const compareCount = useCompare((s) => s.ids.length);
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) setNavOpen(false);
  }, [pathname, setNavOpen]);

  const linkCls = "flex min-h-11 items-center gap-3 rounded-[10px] px-2 text-[15px] font-medium text-ink-900 hover:bg-navy-50";
  // Top-level links line up with the accordion titles (Shop, About), keeping their hover padding.
  const topCls = "-mx-2 flex min-h-11 items-center gap-3 rounded-[10px] px-2 text-sm font-semibold text-navy-900 hover:bg-navy-50";
  const utilCls = `${linkCls} -mx-2`;

  return (
    <Sheet open={navOpen} onOpenChange={setNavOpen} title="Menu" className="!w-[85%] max-w-sm">
      <div className="px-5 pb-8">
        <Link href="/" className={`${topCls} mt-1`}>
          Home
        </Link>
        <Accordion
          dense
          headingLevel={2}
          items={[
            {
              id: "shop",
              title: "Shop",
              content: (
                <ul className="space-y-0.5">
                  <li>
                    <Link href="/shop" className={linkCls}>
                      All products
                    </Link>
                  </li>
                  {categories.map((c) => (
                    <li key={c.id}>
                      <Link href={categoryHref(c)} className={linkCls} style={{ paddingLeft: c.parentId ? 28 : 8 }}>
                        <CategoryIcon name={c.icon} className="size-4 text-navy-700" />
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ),
            },
            {
              id: "printer",
              title: "Shop by Printer",
              content: (
                <ul className="grid grid-cols-2 gap-1">
                  {PRINTER_MENU.map((p) => (
                    <li key={p.id}>
                      <Link href={`/shop?printer=${p.id}`} className={linkCls}>
                        <span className="flex w-12 shrink-0 justify-center"><PrinterLogo id={p.id} height={13} /></span>
                        {p.label}
                      </Link>
                    </li>
                  ))}
                  <li className="col-span-2">
                    <Link href="/printer-finder" className={`${linkCls} font-semibold text-navy-700`}>
                      Open the printer finder
                    </Link>
                  </li>
                </ul>
              ),
            },
          ]}
        />
        <ul>
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={topCls}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <Accordion
          dense
          headingLevel={2}
          items={[
            {
              id: "about",
              title: "About",
              content: (
                <ul className="space-y-0.5">
                  {ABOUT_MENU.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={linkCls}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ),
            },
          ]}
        />
        <Link href={CONTACT_LINK.href} className={topCls}>
          {CONTACT_LINK.label}
        </Link>
        <div className="mt-4 space-y-1 border-t border-line pt-4">
          <a href={site.phoneHref} className={utilCls}>
            <Phone aria-hidden className="size-4 text-navy-700" />
            {site.phone}
          </a>
          <Link href="/cart" className={utilCls}>
            <ShoppingCart aria-hidden className="size-4 text-navy-700" />
            Cart
          </Link>
          <Link href="/checkout" className={utilCls}>
            <CreditCard aria-hidden className="size-4 text-navy-700" />
            Checkout
          </Link>
          <Link href="/wishlist" className={utilCls}>
            <Heart aria-hidden className="size-4 text-navy-700" />
            Wishlist
          </Link>
          <Link href="/compare" className={utilCls}>
            <GitCompareArrows aria-hidden className="size-4 text-navy-700" />
            Compare{hydrated && compareCount > 0 ? ` (${compareCount})` : ""}
          </Link>
        </div>
      </div>
    </Sheet>
  );
}
