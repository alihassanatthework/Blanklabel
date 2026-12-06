import type { Metadata } from "next";
import type { Faq, Product, SiteConfig } from "@/types";
import { SITE_URL } from "./config";
import { optionsOf } from "./pricing";
import { mediaSize } from "./utils";

/** Absolute URL for a site path (JSON-LD and Open Graph need full URLs). */
export const absUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`);

/** Generated share image (1200x630) with the page title on the brand background. */
export const ogImageUrl = (title: string, sub?: string) => `/og?title=${encodeURIComponent(title.slice(0, 90))}${sub ? `&sub=${encodeURIComponent(sub.slice(0, 90))}` : ""}`;

/** generateMetadata helper: '{Page} | BlankLabels.com', description <= 155 chars, canonical, Open Graph and Twitter card. */
export function pageMetadata({
  title,
  description,
  path,
  absoluteTitle,
  image,
  ogTitle,
  ogDescription,
  canonical,
  noindex,
  type = "website",
}: {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
  /** Share image (path or URL); defaults to a generated image with the title. */
  image?: string;
  ogTitle?: string;
  ogDescription?: string;
  canonical?: string;
  noindex?: boolean;
  type?: "website" | "article";
}): Metadata {
  const clip = (d: string) => (d.length > 155 ? `${d.slice(0, 152).trimEnd()}...` : d);
  const desc = clip(description);
  const img = image || ogImageUrl(ogTitle || title);
  const shareTitle = ogTitle || title;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description: desc,
    alternates: { canonical: canonical || path },
    openGraph: { title: shareTitle, description: clip(ogDescription || description), url: path, type, siteName: "BlankLabels.com", locale: "en_US", images: [{ url: img, width: 1200, height: 630, alt: shareTitle }] },
    twitter: { card: "summary_large_image", title: shareTitle, description: clip(ogDescription || description), images: [img] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      // JSON-LD must be inline; content is our own static data.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export const organizationJsonLd = (site: SiteConfig) => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: "BlankLabels",
  alternateName: "BlankLabels.com",
  url: SITE_URL,
  logo: `${SITE_URL}/apple-icon.png`,
  ...(site.social?.length ? { sameAs: site.social.map((s) => s.href) } : {}),
  email: site.email,
  telephone: site.phone,
  address: {
    "@type": "PostalAddress",
    streetAddress: site.address.line1,
    addressLocality: site.address.city,
    addressRegion: site.address.state,
    postalCode: site.address.zip,
    addressCountry: "US",
  },
});

export const websiteJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "BlankLabels.com",
  url: SITE_URL,
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/search?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
});

export const breadcrumbJsonLd = (items: { label: string; href?: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((c, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: c.label,
    ...(c.href ? { item: `${SITE_URL}${c.href}` } : {}),
  })),
});

export const productJsonLd = (
  p: Product,
  reviews: { author: string; rating: number; body: string; createdAt: string }[] = [],
  opts: { available?: number | null; category?: string; freeShipping?: boolean; returnsDays?: number } = {},
) => {
  const url = `${SITE_URL}/product/${p.slug}`;
  const images = (p.images?.length ? p.images.map((i) => absUrl(mediaSize(i, "large"))) : [absUrl(ogImageUrl(p.name, `${p.sku} · Made in USA`))]).slice(0, 6);
  const availability = opts.available === 0 ? "https://schema.org/OutOfStock" : "https://schema.org/InStock";
  const validUntil = `${new Date().getUTCFullYear() + 1}-12-31`;
  const shipping = opts.freeShipping
    ? {
        shippingDetails: {
          "@type": "OfferShippingDetails",
          shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "USD" },
          shippingDestination: { "@type": "DefinedRegion", addressCountry: "US" },
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
            transitTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 5, unitCode: "DAY" },
          },
        },
      }
    : {};
  const returns = opts.returnsDays
    ? {
        hasMerchantReturnPolicy: {
          "@type": "MerchantReturnPolicy",
          applicableCountry: "US",
          returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
          merchantReturnDays: opts.returnsDays,
          returnMethod: "https://schema.org/ReturnByMail",
        },
      }
    : {};
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: p.name,
    sku: p.sku,
    mpn: p.sku,
    url,
    image: images,
    description: p.seo?.description || p.description,
    brand: { "@type": "Brand", name: "BlankLabels" },
    manufacturer: { "@type": "Organization", name: "BlankLabels.com", url: SITE_URL },
    countryOfOrigin: "US",
    ...(opts.category ? { category: opts.category } : {}),
    width: { "@type": "QuantitativeValue", value: p.widthIn, unitCode: "INH" },
    height: { "@type": "QuantitativeValue", value: p.lengthIn, unitCode: "INH" },
    additionalProperty: Object.entries(p.specs).slice(0, 12).map(([name, value]) => ({ "@type": "PropertyValue", name, value })),
    offers: optionsOf(p).map((o) => ({
      "@type": "Offer",
      name: o.label,
      url,
      sku: p.sku,
      priceCurrency: "USD",
      price: o.price.toFixed(2),
      priceValidUntil: validUntil,
      availability,
      itemCondition: "https://schema.org/NewCondition",
      eligibleQuantity: { "@type": "QuantitativeValue", value: o.units * p.labelsPerUnit, unitText: "labels" },
      seller: { "@type": "Organization", name: "BlankLabels.com" },
      ...shipping,
      ...returns,
    })),
    ...(reviews.length
      ? {
          aggregateRating: { "@type": "AggregateRating", ratingValue: (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1), reviewCount: reviews.length, bestRating: 5, worstRating: 1 },
          review: reviews.slice(0, 10).map((r) => ({
            "@type": "Review", author: { "@type": "Person", name: r.author }, datePublished: r.createdAt.slice(0, 10), reviewBody: r.body || undefined,
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
          })),
        }
      : {}),
  };
};

/** Products listed on a category page, for search engines. */
export const itemListJsonLd = (name: string, products: Pick<Product, "slug" | "name">[]) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  numberOfItems: products.length,
  itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/product/${p.slug}`, name: p.name })),
});

export const articleJsonLd = (a: { title: string; description: string; path: string; published?: Date | null; modified?: Date | null; author?: string | null; image?: string }) => ({
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  headline: a.title.slice(0, 110),
  description: a.description,
  mainEntityOfPage: absUrl(a.path),
  url: absUrl(a.path),
  image: [absUrl(a.image || ogImageUrl(a.title))],
  ...(a.published ? { datePublished: new Date(a.published).toISOString() } : {}),
  ...(a.modified || a.published ? { dateModified: new Date((a.modified || a.published)!).toISOString() } : {}),
  author: a.author ? { "@type": "Person", name: a.author } : { "@type": "Organization", name: "BlankLabels.com", url: SITE_URL },
  publisher: { "@type": "Organization", name: "BlankLabels.com", url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.svg` } },
});

export const faqJsonLd = (faqs: Faq[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});
