import { BadgeDollarSign, RotateCcw, Truck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import type { Printer, SiteConfig } from "@/types";
import { HeroScene } from "./HeroScene";
import { PrinterFinderCard } from "./PrinterFinderCard";

const H1 = "Shipping & thermal labels, made in the USA.";

/**
 * Entrance is CSS-driven (rise-in with 60 ms word stagger) so the LCP heading paints without
 * waiting for hydration; the print-and-ship loop is CSS too and switches off under reduced motion.
 */
export function Hero({ printers, site }: { printers: Printer[]; site: SiteConfig }) {
  const words = H1.split(" ");
  const d = (i: number) => ({ animationDelay: `${i * 60}ms` });
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -right-40 size-[720px] rounded-full bg-[radial-gradient(closest-side,rgba(31,58,95,0.14),transparent)]" />
        <div className="barcode-stripe absolute inset-x-0 bottom-0 h-24 text-navy-700/[0.035]" />
      </div>
      <div className="container-x relative grid items-center gap-10 py-10 md:py-14 lg:min-h-[640px] lg:grid-cols-12 lg:gap-6 lg:py-16">
        <div className="lg:col-span-6">
          <div className="rise-in" style={d(0)}>
            <Badge variant="made-in-usa">Made in USA - Charlotte, NC</Badge>
          </div>
          <h1 id="hero-title" className="text-display mt-5 max-w-[14ch]">
            {words.map((w, i) => (
              <span key={i} className="rise-in inline-block" style={d(i + 1)}>
                {w}
                {i < words.length - 1 && " "}
              </span>
            ))}
          </h1>
          <p className="rise-in mt-5 max-w-xl text-lg text-ink-600" style={d(words.length + 1)}>
            Factory-direct prices on fanfold, rolls, integrated and sheet labels - guaranteed to fit your printer, shipped free.
          </p>
          <div className="rise-in mt-7 flex flex-col gap-3 sm:flex-row" style={d(words.length + 2)}>
            <ButtonLink href="/shop" variant="navy" className="bg-logo-blue">Shop labels</ButtonLink>
            <ButtonLink href="/custom-labels" variant="secondary">
              Get a custom quote
            </ButtonLink>
          </div>
          <ul className="rise-in mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-navy-900" style={d(words.length + 3)}>
            {[
              { icon: Truck, label: site.shippingLabel },
              { icon: RotateCcw, label: site.returnsLabel },
              { icon: BadgeDollarSign, label: "Price Beat Promise" },
            ].map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2">
                <Icon aria-hidden className="size-[18px] text-teal-600" strokeWidth={1.75} />
                {label}
              </li>
            ))}
          </ul>
          <PrinterFinderCard printers={printers} className="rise-in mt-8 lg:hidden" />
        </div>

        <div className="hidden sm:block lg:col-span-6">
          <div className="mx-auto max-w-[500px]">
            <HeroScene />
            <PrinterFinderCard printers={printers} className="rise-in mt-4 hidden lg:block" />
          </div>
        </div>
      </div>
    </section>
  );
}
