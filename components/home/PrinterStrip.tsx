import Link from "next/link";
import { Printer as PrinterIcon } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { Printer } from "@/types";

// Official brand logos (from each maker's website; Zebra from Simple Icons). Eltron is a Zebra brand.
const LOGOS: Record<string, { src: string; h: string }> = {
  rollo: { src: "/brands/rollo.webp", h: "h-7" },
  zebra: { src: "/brands/zebra.svg", h: "h-6" },
  eltron: { src: "/brands/zebra.svg", h: "h-6" },
  munbyn: { src: "/brands/munbyn.svg", h: "h-5" },
  "dymo-4xl": { src: "/brands/dymo.svg", h: "h-5" },
  brother: { src: "/brands/brother.svg", h: "h-5" },
};

/** Printer tiles: the maker's logo above the name. */
export function PrinterStrip({ printers }: { printers: Printer[] }) {
  return (
    <section aria-labelledby="printer-title" className="section-y">
      <div className="container-x">
        <SectionHeading
          id="printer-title"
          title="Shop by printer"
          subtitle="Pick your printer and see only the labels guaranteed to fit."
          action={{ label: "Open printer finder", href: "/printer-finder" }}
        />
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {printers.map((p, i) => (
            <Reveal as="li" key={p.id} index={i} y={12}>
              <Link
                href={`/shop?printer=${p.id}`}
                className="group flex h-28 flex-col items-center justify-center gap-2.5 rounded-[16px] border border-line bg-white text-center shadow-sm transition-colors duration-200 hover:bg-navy-50"
              >
{LOGOS[p.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- tiny static logo files
                  <img
                    src={LOGOS[p.id].src}
                    alt=""
                    className={`${LOGOS[p.id].h} w-auto max-w-[80%] object-contain transition-transform duration-200 motion-safe:group-hover:-translate-y-1`}
                  />
                ) : (
                  <PrinterIcon
                    aria-hidden
                    className="size-6 text-navy-700 transition-transform duration-200 motion-safe:group-hover:-translate-y-1"
                    strokeWidth={1.75}
                  />
                )}
                <span className="font-[family-name:var(--font-jakarta)] text-[17px] font-bold text-navy-900">{p.name}</span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
