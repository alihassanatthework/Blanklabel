"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CreditCard, GitCompareArrows, Heart, LayoutDashboard, LogIn, LogOut, Phone, Printer, ShoppingCart, User, UserPlus } from "lucide-react";
import { useEffect, useRef } from "react";
import { isStaff, useAuth } from "@/lib/store/auth";
import { useCart } from "@/lib/store/cart";
import { useCompare } from "@/lib/store/compare";
import { Accordion } from "@/components/ui/Accordion";
import { CategoryIcon } from "@/components/ui/icons";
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
  const router = useRouter();
  const { user, signOut } = useAuth();
  const hydrated = useHydrated();
  const compareCount = useCompare((s) => s.ids.length);
  const doSignOut = async () => {
    setNavOpen(false);
    await signOut();
    useCart.getState().clear();
    router.push("/");
    router.refresh();
  };
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) setNavOpen(false);
  }, [pathname, setNavOpen]);

  const linkCls = "flex min-h-11 items-center gap-3 rounded-[10px] px-2 text-[15px] font-medium text-ink-900 hover:bg-navy-50";

  return (
    <Sheet open={navOpen} onOpenChange={setNavOpen} title="Menu" className="!w-[85%] max-w-sm">
      <div className="px-5 pb-8">
        <Link href="/" className={`${linkCls} mt-1`}>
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
                        <Printer aria-hidden className="size-4 text-navy-700" />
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
              <Link href={l.href} className={linkCls}>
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
        <Link href={CONTACT_LINK.href} className={linkCls}>
          {CONTACT_LINK.label}
        </Link>
        <div className="mt-4 space-y-1 border-t border-line pt-4">
          <a href={site.phoneHref} className={linkCls}>
            <Phone aria-hidden className="size-4 text-navy-700" />
            {site.phone}
          </a>
          <p className="px-2 pt-2 text-xs font-semibold tracking-[0.12em] text-ink-600 uppercase">My account</p>
          {user ? (
            <>
              <Link href="/account" className={linkCls}>
                <User aria-hidden className="size-4 text-navy-700" />
                My account ({user.name})
              </Link>
              {isStaff(user) && (
                <Link href="/admin" className={linkCls}>
                  <LayoutDashboard aria-hidden className="size-4 text-navy-700" />
                  Admin dashboard
                </Link>
              )}
            </>
          ) : (
            <>
              <Link href="/login" className={linkCls}>
                <LogIn aria-hidden className="size-4 text-navy-700" />
                Sign in
              </Link>
              <Link href="/register" className={linkCls}>
                <UserPlus aria-hidden className="size-4 text-navy-700" />
                Create account
              </Link>
            </>
          )}
          <Link href="/cart" className={linkCls}>
            <ShoppingCart aria-hidden className="size-4 text-navy-700" />
            Cart
          </Link>
          <Link href="/checkout" className={linkCls}>
            <CreditCard aria-hidden className="size-4 text-navy-700" />
            Checkout
          </Link>
          <Link href="/wishlist" className={linkCls}>
            <Heart aria-hidden className="size-4 text-navy-700" />
            Wishlist
          </Link>
          <Link href="/compare" className={linkCls}>
            <GitCompareArrows aria-hidden className="size-4 text-navy-700" />
            Compare{hydrated && compareCount > 0 ? ` (${compareCount})` : ""}
          </Link>
          {user && (
            <button type="button" onClick={doSignOut} className={`${linkCls} w-full text-left`}>
              <LogOut aria-hidden className="size-4 text-navy-700" />
              Sign out
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
