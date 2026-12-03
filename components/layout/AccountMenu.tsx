"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, GitCompareArrows, Heart, LayoutDashboard, LogIn, LogOut, Package, ShoppingCart, User, UserPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isStaff, useAuth } from "@/lib/store/auth";
import { useCart } from "@/lib/store/cart";
import { ACCOUNT_LINKS } from "@/lib/nav";
import { cn } from "@/lib/utils";

const LINK_ICONS: Record<string, typeof ShoppingCart> = { Cart: ShoppingCart, Checkout: CreditCard, Wishlist: Heart, Compare: GitCompareArrows };

const item =
  "flex min-h-10 w-full items-center gap-2.5 rounded-[8px] px-3 text-left text-[14px] font-medium text-ink-900 hover:bg-navy-50 focus-visible:bg-navy-50";

/** Desktop account dropdown: sign in / create account when signed out; account, orders, admin and sign out when signed in. */
export function AccountMenu({ className, iconCls }: { className?: string; iconCls: string }) {
  const { user, ready, signOut } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = user ? `My account: ${user.name}` : "My account";
  const doSignOut = async () => {
    setOpen(false);
    await signOut();
    useCart.getState().clear();
    router.push("/");
    router.refresh();
  };

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(iconCls, "xl:w-auto xl:gap-1.5 xl:rounded-full xl:px-3")}
      >
        <span className="relative flex">
          <User aria-hidden className="size-5" strokeWidth={1.75} />
          {ready && user && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-500" />}
        </span>
        {/* Same wording as the live store's menu */}
        <span aria-hidden className="hidden text-[14px] font-medium whitespace-nowrap text-ink-900 xl:inline">My account</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-64 rounded-[12px] border border-line bg-white p-2 shadow-lg" onClick={() => setOpen(false)}>
          {user ? (
            <>
              <div className="border-b border-line px-3 pt-1 pb-2.5">
                <p className="truncate text-sm font-semibold text-navy-900">{user.name}</p>
                <p className="truncate text-xs text-ink-600">{user.email}</p>
              </div>
              <div className="pt-1.5">
                <Link role="menuitem" href="/account" className={item}>
                  <Package aria-hidden className="size-4 text-navy-700" /> My account &amp; orders
                </Link>
                {isStaff(user) && (
                  <Link role="menuitem" href="/admin" className={item}>
                    <LayoutDashboard aria-hidden className="size-4 text-navy-700" /> Admin dashboard
                  </Link>
                )}
                <button type="button" role="menuitem" onClick={doSignOut} className={item}>
                  <LogOut aria-hidden className="size-4 text-navy-700" /> Sign out
                </button>
              </div>
            </>
          ) : (
            <>
              <Link role="menuitem" href="/login" className={item}>
                <LogIn aria-hidden className="size-4 text-navy-700" /> Sign in
              </Link>
              <Link role="menuitem" href="/register" className={item}>
                <UserPlus aria-hidden className="size-4 text-navy-700" /> Create account
              </Link>
            </>
          )}
          <div className="mt-1.5 border-t border-line pt-1.5">
            {ACCOUNT_LINKS.map((l) => {
              const Icon = LINK_ICONS[l.label] ?? Package;
              return (
                <Link key={l.href} role="menuitem" href={l.href} className={item}>
                  <Icon aria-hidden className="size-4 text-navy-700" /> {l.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
