import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingHeader } from "@/components/listing/ListingHeader";
import { ProductListing } from "@/components/listing/ProductListing";
import { getCategories, getCategoryBySlugPath, getProducts } from "@/lib/data";
import { categoryHref } from "@/lib/data/categories";
import { ChevronDown } from "lucide-react";
import { CATEGORY_SEO } from "@/lib/category-seo";
import { faqJsonLd, itemListJsonLd, JsonLd, pageMetadata } from "@/lib/seo";

type Params = { slug: string[] };

export const dynamicParams = false;

export async function generateStaticParams(): Promise<Params[]> {
  const cats = await getCategories();
  return cats.map((c) => ({ slug: c.path }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCategoryBySlugPath(slug);
  if (!c) return {};
  const seo = CATEGORY_SEO[c.id];
  return pageMetadata({ title: seo?.title ?? c.name, description: seo?.description ?? c.description, path: categoryHref(c) });
}

/** One segment = group or standalone category; two segments = group/leaf. */
export default async function CategoryPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const category = await getCategoryBySlugPath(slug);
  if (!category) notFound();

  const [all, initial] = await Promise.all([getCategories(), getProducts({ category: category.id })]);
  const parent = all.find((c) => c.id === category.parentId);
  const subcategories = all.filter((c) => c.parentId === category.id);
  const counts: Record<string, number> = {};
  for (const s of subcategories) counts[s.id] = (await getProducts({ category: s.id })).total;

  const crumbs = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    ...(parent ? [{ label: parent.name, href: categoryHref(parent) }] : []),
    { label: category.name },
  ];

  const seo = CATEGORY_SEO[category.id];
  return (
    <>
      <JsonLd data={itemListJsonLd(seo?.title ?? category.name, initial.items)} />
      {seo?.faqs.length ? <JsonLd data={faqJsonLd(seo.faqs.map((f, i) => ({ id: String(i), scope: "custom", ...f })))} /> : null}
      <ListingHeader crumbs={crumbs} title={category.name} intro={category.description} subcategories={subcategories} counts={counts} />
      <div className="container-x py-8 lg:py-10">
        <ProductListing categoryId={category.id} initial={initial} />
      </div>
      {seo && (
        <section aria-labelledby="category-guide" className="border-line border-t bg-white">
          <div className="container-x grid gap-10 py-12 lg:grid-cols-2 lg:py-16">
            <div>
              <h2 id="category-guide" className="text-h2">{seo.guideTitle}</h2>
              <div className="text-ink-600 mt-4 space-y-4 leading-relaxed">{seo.guide.map((t) => <p key={t}>{t}</p>)}</div>
            </div>
            {seo.faqs.length > 0 && (
              <div>
                <h2 className="text-h3">Common questions</h2>
                <div className="border-line divide-line mt-4 divide-y rounded-[16px] border px-5">
                  {seo.faqs.map((f) => (
                    <details key={f.q} className="group">
                      <summary className="text-navy-900 flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                        <h3 className="text-inherit" style={{ fontFamily: "inherit" }}>{f.q}</h3>
                        <ChevronDown aria-hidden className="text-navy-700 size-5 shrink-0 transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="text-ink-600 pb-4">{f.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </>
  );
}
