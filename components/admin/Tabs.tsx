"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Tabs that keep every panel mounted (hidden) so all fields submit with the form. */
export function Tabs({ tabs, children }: { tabs: { id: string; label: string }[]; children: React.ReactNode[] }) {
  const [active, setActive] = useState(tabs[0].id);
  return (
    <div>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-line">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={active === t.id} onClick={() => setActive(t.id)} className={cn("rounded-t-[8px] px-3 py-2 text-sm font-semibold", active === t.id ? "bg-navy-700 text-white" : "text-navy-900 hover:bg-navy-50")}>
            {t.label}
          </button>
        ))}
      </div>
      {children.map((c, i) => (
        <div key={tabs[i].id} role="tabpanel" hidden={active !== tabs[i].id} className="pt-4">
          {c}
        </div>
      ))}
    </div>
  );
}
