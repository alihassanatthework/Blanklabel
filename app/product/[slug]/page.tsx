import type { Metadata } from "next";
import { BoughtTogether } from "@/components/product/BoughtTogether";
import { BuyBox } from "@/components/product/BuyBox";
import { ProductHeader } from "@/components/product/ProductHeader";
import { ProductCarousel } from "@/components/product/ProductCarousel";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductReviews } from "@/components/product/ProductReviews";
import { ProductTabs } from "@/components/product/ProductTabs";
import { Breadcrumbs } from "@/components/ui/misc";
import { getAllProducts, getCategories, getProductBySlug, getRelatedProducts, getSiteConfig } from "@/lib/data";
import { categoryHref } from "@/lib/data/categories";
import { redirectOrNotFound } from "@/lib/server/redirects";
import { approvedReviews, reviewSettings } from "@/lib/server/reviews";
import { unstable_cache } from "next/cache";
import { ProductFaqs } from "@/components/product/ProductFaqs";
import { availability } from "@/lib/server/inventory";
import { defaultSeoDescription, defaultSeoTitle, productFaqs } from "@/lib/product-seo";
import { breadcrumbJsonLd, JsonLd, ogImageUrl, pageMetadata, productJsonLd } from "@/lib/seo";
import { fromPerLabel } from "@/lib/pricing";
import { mediaSize, perLabelMoney } from "@/lib/utils";

type Params = { slug: string };

// Unknown slugs render on demand so old product URLs can be redirected (WooCommerce slugs, earlier demo slugs).
export const dynamicParams = true;

export async function generateStaticParams(): Promise<Params[]> {
  return (await getAllProducts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  if (!p) return {};
  const s = p.seo ?? {};
  const fallbackDesc = `${defaultSeoDescription(p)} From ${perLabelMoney(fromPerLabel(p))} per label.`;
  return pageMetadata({
    title: s.title || defaultSeoTitle(p),
    description: s.description || (fallbackDesc.length <= 155 ? fallbackDesc : defaultSeoDescription(p)),
    path: `/product/${p.slug}`,
    canonical: s.canonical,
    ogTitle: s.ogTitle,
    ogDescription: s.ogDescription,
    image: s.ogImage || (p.images?.length ? mediaSize(p.images[0], "large") : ogImageUrl(p.name, `From ${perLabelMoney(fromPerLabel(p))} per label · Made in USA`)),
    noindex: s.noindex,
  });
}

// Stock for structured data; refreshed every few minutes rather than on every request.
const stockFor = unstable_cache(async (sku: string) => (await availability([sku]))[sku] ?? null, ["seo-stock"], { revalidate: 300, tags: ["catalog"] });

export default async function ProductPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return redirectOrNotFound(`/product/${slug}`);
  const [categories, related, site, rv, rs, stock] = await Promise.all([getCategories(), getRelatedProducts(p.id, 8), getSiteConfig(), approvedReviews(p.id), reviewSettings(), stockFor(p.sku)]);
  const showReviews = rs.reviewsEnabled && rv.open;
  const cat = categories.find((c) => c.id === p.categoryId)!;
  const faqs = productFaqs(p, { returnsDays: site.returnsDays, freeShipping: site.freeShipping });
  const parent = categories.find((c) => c.id === cat.parentId);
  const crumbs = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    ...(parent ? [{ label: parent.name, href: categoryHref(parent) }] : []),
    { label: cat.name, href: categoryHref(cat) },
    { label: p.shortName },
  ];

  return (
    <div className="pb-24 lg:pb-0">
      <JsonLd data={productJsonLd(p, showReviews && rs.ratingsEnabled ? rv.reviews : [], { available: stock, category: [parent?.name, cat.name].filter(Boolean).join(" > "), freeShipping: site.freeShipping, returnsDays: site.returnsDays })} />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <div className="container-x pt-6 pb-12 lg:pt-8">
        <Breadcrumbs items={crumbs} />
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
          <ProductGallery product={p} />
          <div>
            <ProductHeader product={p} showRating={showReviews && rs.ratingsEnabled} />
            <BuyBox product={p} site={site} />
          </div>
        </div>

        <div id="details" className="mt-14 scroll-mt-24">
          <ProductTabs product={p} site={site} />
        </div>

        {showReviews && (
          <div className="mt-14">
            <ProductReviews reviews={rv.reviews} ratings={rs.ratingsEnabled} />
          </div>
        )}

        <div className="mt-14">
          <ProductFaqs faqs={faqs} />
        </div>

        <div className="mt-14">
          <BoughtTogether product={p} companions={related.slice(0, 2)} />
        </div>

        <section aria-labelledby="related-title" className="mt-14">
          <h2 id="related-title" className="text-h2 mb-6">
            Related products
          </h2>
          <ProductCarousel products={related} label="Related products" />
        </section>
      </div>
    </div>
  );
}
