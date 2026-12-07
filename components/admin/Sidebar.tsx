"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Image as ImageIcon, Inbox, LayoutDashboard, Package, Palette, Plug, Settings, ShieldCheck, ShoppingBag, Signpost, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavGroup } from "@/lib/admin/nav";

type Badges = Record<string, number>;
const ICONS = { dashboard: LayoutDashboard, orders: ShoppingBag, products: Package, media: ImageIcon, appearance: Palette, forms: Inbox, redirects: Signpost, users: Users, settings: Settings, security: ShieldCheck, integrations: Plug };

/** Collapsible admin menu, grouped into sections. Active group opens automatically. */
export function Sidebar({ groups, badges }: { groups: (NavGroup & { items?: (NonNullable<NavGroup["items"]>[number])[] })[]; badges: Badges }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  const best = (g: NavGroup) => (g.items ? [...g.items].sort((a, b) => b.href.length - a.href.length).find((i) => active(i.href))?.href : undefined);
  return (
    <aside className="lg:w-60 lg:shrink-0">
      <button type="button" className="mb-3 rounded-[8px] border border-line px-3 py-1.5 text-sm font-semibold text-navy-900 lg:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide menu" : "Menu"}
      </button>
      <nav aria-label="Admin" className={cn("space-y-1 rounded-[14px] border border-line bg-white p-2 text-sm lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto", open ? "block" : "hidden lg:block")}>
        {groups.map((g, n) => {
          const Icon = ICONS[g.icon as keyof typeof ICONS];
          const on = g.href ? active(g.href) : !!best(g);
          const topHref = g.href ?? g.items![0].href;
          return (
            <div key={g.label}>
              {g.section !== groups[n - 1]?.section && <p className="px-3 pt-3 pb-1 text-[11px] font-bold tracking-wider text-ink-400 uppercase">{g.section}</p>}
              <Link href={topHref} className={cn("flex items-center gap-2.5 rounded-[10px] px-3 py-2 font-semibold", on ? "bg-logo-blue text-white" : "text-navy-900 hover:bg-navy-50")}>
                {Icon && <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />}
                <span className="flex-1">{g.label}</span>
                {g.items?.some((i) => i.badge && badges[i.badge]) && <span className="rounded-full bg-action-500 px-1.5 text-xs text-white">{g.items.reduce((n, i) => n + (i.badge ? (badges[i.badge] ?? 0) : 0), 0)}</span>}
                {g.href && g.label === "Comments" && badges.comments ? <span className="rounded-full bg-action-500 px-1.5 text-xs text-white">{badges.comments}</span> : null}
              </Link>
              {on && g.items && (
                <ul className="mt-0.5 mb-1 ml-3 border-l border-line pl-2">
                  {g.items.map((i) => (
                    <li key={i.href}>
                      <Link href={i.href} className={cn("flex items-center justify-between rounded px-2 py-1", best(g) === i.href ? "font-bold text-navy-900" : "text-ink-600 hover:text-navy-900")}>
                        {i.label}
                        {i.badge && badges[i.badge] ? <span className="rounded-full bg-action-500 px-1.5 text-xs text-white">{badges[i.badge]}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
