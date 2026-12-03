import type { Metadata } from "next";
import { BestSellers } from "@/components/home/BestSellers";
import { BulkSample } from "@/components/home/BulkSample";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { CustomBand } from "@/components/home/CustomBand";
import { FaqSection } from "@/components/home/FaqSection";
import { Hero } from "@/components/home/Hero";
import { MaterialsTeaser } from "@/components/home/MaterialsTeaser";
import { NewsTeaser } from "@/components/home/NewsTeaser";
import { PricingExplainer } from "@/components/home/PricingExplainer";
import { PrinterStrip } from "@/components/home/PrinterStrip";
import { Reviews } from "@/components/home/Reviews";
import { TrustBar } from "@/components/home/TrustBar";
import { WhyUs } from "@/components/home/WhyUs";
import {
  getAllProducts,
  getCategories,
  getFaqs,
  getNews,
  getPrinters,
  getProductBySlug,
  getReviews,
  getSiteConfig,
} from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import { BlockRenderer } from "@/components/blocks/BlockRenderer";
import { homepageCfg, sectionActive, staticHomepage } from "@/lib/server/homepage";

export const metadata: Metadata = pageMetadata({
  title: "Made in USA Shipping & Thermal Labels | BlankLabels.com",
  absoluteTitle: true,
  description:
    "Factory-direct 4x6 shipping labels, thermal rolls, fanfold, integrated and sheet labels. Made in Charlotte, NC. Free US shipping and our Price Beat Promise.",
  path: "/",
});

// Homepage: 16 blocks in spec order (announcement bar, header and footer come from the layout).
export default async function Home() {
  const [products, categories, printers, site, faqs, reviews, news, featured] = await Promise.all([
    getAllProducts(),
    getCategories(),
    getPrinters(),
    getSiteConfig(),
    getFaqs("home"),
    getReviews(),
    getNews(),
    getProductBySlug("4-x-6-direct-thermal-labels-fanfolded"),
  ]);
  const bestSellers = products.filter((p) => p.bestSeller).sort((a, b) => a.sortRank - b.sortRank);
  const [hp, page] = await Promise.all([homepageCfg(), staticHomepage()]);
  if (page) return <div className="container-x py-8 lg:py-12"><BlockRenderer blocks={page.content} /></div>;
  const parts: Record<string, React.ReactNode> = {
    hero: <Hero printers={printers} site={site} />,
    trust: <TrustBar site={site} />,
    categories: <CategoryGrid categories={categories} products={products} />,
    bestsellers: <BestSellers products={bestSellers} />,
    pricing: featured ? <PricingExplainer product={featured} /> : null,
    why: <WhyUs />,
    printers: <PrinterStrip printers={printers} />,
    custom: <CustomBand />,
    bulk: <BulkSample />,
    reviews: <Reviews reviews={reviews} site={site} />,
    materials: <MaterialsTeaser />,
    faq: <FaqSection faqs={faqs} />,
    news: <NewsTeaser news={news} />,
    cms: hp.blocks.length ? <div className="container-x py-8"><BlockRenderer blocks={hp.blocks} /></div> : null,
  };
  return (
    <>
      {hp.sections.filter((s) => sectionActive(s)).map((s) => <div key={s.id} style={{ display: "contents" }}>{parts[s.id]}</div>)}
    </>
  );
}
