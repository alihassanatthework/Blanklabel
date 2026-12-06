"use client";

import { useState } from "react";

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/** Star rating input (1-5) for the review form. Keyboard: the stars are a radio group. */
export function StarPicker({ name = "rating" }: { name?: string }) {
  const [value, setValue] = useState(0);
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <fieldset>
      <legend className="text-navy-900 mb-1.5 text-sm font-semibold">Your rating</legend>
      <div className="flex items-center gap-3">
        <div className="flex" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
              <input type="radio" name={name} value={n} required className="peer sr-only" checked={value === n} onChange={() => setValue(n)} />
              <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
              <svg width="30" height="30" viewBox="0 0 20 20" aria-hidden className="rounded peer-focus-visible:ring-2 peer-focus-visible:ring-navy-700">
                <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" fill={n <= shown ? "#F59E0B" : "#DCE3EC"} />
              </svg>
            </label>
          ))}
        </div>
        <span className="text-ink-600 min-w-20 text-sm" aria-live="polite">{WORDS[shown]}</span>
      </div>
    </fieldset>
  );
}
