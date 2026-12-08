import Link from "next/link";
import { Printer as PrinterIcon } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { Printer } from "@/types";

const TONES = [
  "bg-[#FFEDE3] text-[#D4561C]",
  "bg-[#E6F0FF] text-[#1D5FD1]",
  "bg-[#E3F6EC] text-[#178A4C]",
  "bg-[#F1E8FF] text-[#7A3FD1]",
  "bg-[#FFF3D6] text-[#B7791F]",
  "bg-[#E0F5F7] text-[#0E8A9A]",
  "bg-[#FFE6EC] text-[#C8264E]",
];

/** Brand names as plain text (ASSUMPTION: no third-party logo rights). */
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
                <span className={`flex size-11 items-center justify-center rounded-full transition-transform duration-200 motion-safe:group-hover:-translate-y-1 ${TONES[i % TONES.length]}`}>
                  <PrinterIcon aria-hidden className="size-6" strokeWidth={1.75} />
                </span>
                <span className="font-[family-name:var(--font-jakarta)] text-[17px] font-bold text-navy-900">{p.name}</span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
