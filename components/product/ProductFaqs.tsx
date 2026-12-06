import { ChevronDown } from "lucide-react";
import { faqJsonLd, JsonLd } from "@/lib/seo";

/** Product questions and answers. Native <details> keeps every answer in the page HTML (readable by search engines) while staying collapsed. */
export function ProductFaqs({ faqs }: { faqs: { q: string; a: string }[] }) {
  if (!faqs.length) return null;
  return (
    <section aria-labelledby="product-faq-title" className="scroll-mt-24" id="faq">
      <JsonLd data={faqJsonLd(faqs.map((f, i) => ({ id: String(i), scope: "custom", ...f })))} />
      <h2 id="product-faq-title" className="text-h2 mb-6">Questions about these labels</h2>
      <div className="border-line divide-line divide-y rounded-[16px] border bg-white px-5 sm:px-7">
        {faqs.map((f) => (
          <details key={f.q} className="group">
            <summary className="text-navy-900 hover:text-navy-700 flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              <h3 className="text-inherit" style={{ fontFamily: "inherit" }}>{f.q}</h3>
              <ChevronDown aria-hidden className="text-navy-700 size-5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p className="text-ink-600 pr-8 pb-4">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
