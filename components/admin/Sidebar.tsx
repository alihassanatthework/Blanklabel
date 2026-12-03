"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { NavGroup } from "@/lib/admin/nav";

type Badges = Record<string, number>;

/** WordPress-style collapsible admin menu. Active group opens automatically. */
export function Sidebar({ groups, badges }: { groups: (NavGroup & { items?: (NonNullable<NavGroup["items"]>[number])[] })[]; badges: Badges }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  const best = (g: NavGroup) => (g.items ? [...g.items].sort((a, b) => b.href.length - a.href.length).find((i) => active(i.href))?.href : undefined);
  return (
    <aside className="lg:w-56 lg:shrink-0">
      <button type="button" className="mb-3 rounded-[8px] border border-line px-3 py-1.5 text-sm font-semibold text-navy-900 lg:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide menu" : "Menu"}
      </button>
      <nav aria-label="Admin" className={cn("space-y-0.5 text-sm lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto", open ? "block" : "hidden lg:block")}>
        {groups.map((g) => {
          const on = g.href ? active(g.href) : !!best(g);
          const topHref = g.href ?? g.items![0].href;
          return (
            <div key={g.label}>
              <Link href={topHref} className={cn("flex items-center justify-between rounded-[8px] px-3 py-1.5 font-semibold", on ? "bg-navy-700 text-white" : "text-navy-900 hover:bg-navy-50")}>
                {g.label}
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
