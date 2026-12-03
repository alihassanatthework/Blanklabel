"use client";

import { TrendingDown } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { optionPerLabel, optionSavingsPct, optionsOf, type ProductOption } from "@/lib/pricing";
import { money, perLabelMoney } from "@/lib/utils";
import type { Product } from "@/types";

/** Live price for the chosen option x quantity: per-label price, total and savings (number roll on change). */
export function PriceBlock({
  product: p,
  option,
  qty,
  onChooseOption,
}: {
  product: Product;
  option: ProductOption;
  qty: number;
  onChooseOption?: (units: number) => void;
}) {
  const save = optionSavingsPct(p, option);
  const options = optionsOf(p);
  const next = options[options.findIndex((o) => o.units === option.units) + 1];
  const nextSave = next ? 1 - optionPerLabel(p, next) / optionPerLabel(p, option) : 0;
  return (
    <div aria-live="polite">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-sm text-ink-600">Per label</p>
          <p className="text-3xl font-extrabold text-action-600">
            <AnimatedNumber value={optionPerLabel(p, option)} format={perLabelMoney} />
          </p>
        </div>
        <div>
          <p className="text-sm text-ink-600">
            Total for {qty} × {option.label}
          </p>
          <p className="text-3xl font-extrabold text-navy-900">
            <AnimatedNumber value={option.price * qty} format={money} />
          </p>
        </div>
        <div className="pb-1 text-sm text-ink-600">
          {money(option.price)} each
          {save > 0.005 && (
            <span className="ml-2 font-semibold text-teal-600">
              You save <AnimatedNumber value={save * 100} format={(n) => `${Math.round(n)}%`} /> per label
            </span>
          )}
        </div>
      </div>
      {next && nextSave > 0.005 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 rounded-[10px] bg-action-500/10 px-3 py-2 text-sm font-medium text-action-600">
          <TrendingDown aria-hidden className="size-4" />
          {next.label} costs {Math.round(nextSave * 100)}% less per label.
          {onChooseOption && (
            <button type="button" onClick={() => onChooseOption(next.units)} className="font-semibold underline underline-offset-2">
              Switch to {next.label}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
