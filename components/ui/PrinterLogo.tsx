import { Printer } from "lucide-react";
import { cn } from "@/lib/utils";

// Official brand logos (from each maker's website; Zebra from Simple Icons). Eltron is a Zebra brand.
// `scale` evens out how big each wordmark looks next to the others.
const LOGOS: Record<string, { src: string; scale: number }> = {
  rollo: { src: "/brands/rollo.webp", scale: 1.4 },
  zebra: { src: "/brands/zebra.svg", scale: 1.2 },
  eltron: { src: "/brands/zebra.svg", scale: 1.2 },
  munbyn: { src: "/brands/munbyn.svg", scale: 1 },
  "dymo-4xl": { src: "/brands/dymo.svg", scale: 1 },
  brother: { src: "/brands/brother.svg", scale: 1 },
};

/** A printer maker's logo at a base height in px; printers without a brand (Laser/Inkjet) get the printer icon. */
export function PrinterLogo({ id, height = 20, className }: { id: string; height?: number; className?: string }) {
  const logo = LOGOS[id];
  if (!logo)
    return <Printer aria-hidden className={cn("shrink-0 text-navy-700", className)} style={{ width: height * 1.2, height: height * 1.2 }} strokeWidth={1.75} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static logo files
    <img src={logo.src} alt="" className={cn("w-auto max-w-full shrink-0 object-contain", className)} style={{ height: Math.round(height * logo.scale) }} />
  );
}
