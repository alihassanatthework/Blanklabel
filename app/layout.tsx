import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { BackToTop } from "@/components/layout/BackToTop";
import { CatalogProvider } from "@/components/layout/CatalogProvider";
import { CompareTray } from "@/components/layout/CompareTray";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Providers } from "@/components/layout/Providers";
import { getAllProducts, getCategories, getSiteConfig } from "@/lib/data";
import { NOINDEX, SITE_URL } from "@/lib/config";
import { appearanceCss, getAppearance, idOnly } from "@/lib/server/appearance";
import Script from "next/script";
import { cookies, headers } from "next/headers";
import { cfg } from "@/lib/server/config";
import { getSeo } from "@/lib/server/seo";
import { organizationJsonLd, websiteJsonLd, JsonLd } from "@/lib/seo";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Made in USA Shipping & Thermal Labels | BlankLabels.com",
    template: "%s | BlankLabels.com - Made in USA Labels",
  },
  description:
    "Factory-direct 4x6 shipping labels, thermal rolls, fanfold, integrated and sheet labels. Made in Charlotte, NC. Free US shipping and our Price Beat Promise.",
  // Demo deployment is a preview - keep it out of search indexes.
  robots: NOINDEX ? { index: false, follow: false } : { index: true, follow: true },
  openGraph: { siteName: "BlankLabels.com", type: "website", locale: "en_US" },
};

// Zoom stays enabled (fixes a live-site accessibility issue).
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1F3A" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [products, categories, site, ap] = await Promise.all([getAllProducts(), getCategories(), getSiteConfig(), getAppearance()]);
  const [adv, seo] = await Promise.all([cfg("advanced", { maintenance: false, maintenanceMessage: "" }), getSeo()]);
  const path = (await headers()).get("x-bl-path") ?? "/";
  const staff = !!(await cookies()).get("bl_session");
  if (adv.maintenance && !staff && !/^\/(admin|login|api)(\/|$)/.test(path)) {
    return (
      <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", display: "grid", minHeight: "100vh", placeItems: "center", textAlign: "center", padding: 24 }}>
        <main><h1 style={{ fontSize: 28 }}>Down for maintenance</h1><p style={{ marginTop: 12, color: "#555" }}>{adv.maintenanceMessage || "We'll be back shortly."}</p></main>
      </body></html>
    );
  }
  const ga = idOnly(ap.ga4), gtm = idOnly(ap.gtm), fb = idOnly(ap.metaPixel);
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <head>
        <style id="bl-appearance" dangerouslySetInnerHTML={{ __html: appearanceCss(ap) }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        {gtm && <Script id="gtm" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`}</Script>}
        {ga && <><Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" /><Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}');`}</Script></>}
        {fb && <Script id="fbq" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src='https://connect.facebook.net/en_US/fbevents.js';s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script');fbq('init','${fb}');fbq('track','PageView');`}</Script>}
        <a
          href="#main"
          className="sr-only z-[100] rounded-[10px] bg-navy-900 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        {seo.jsonLdOrg && <JsonLd data={organizationJsonLd(site)} />}
        {seo.jsonLdOrg && <JsonLd data={websiteJsonLd()} />}
        <CatalogProvider products={products} categories={categories} site={site}>
          <Providers>
            <AnnouncementBar />
            <Header />
            <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
              {children}
            </main>
            {ap.footerText && <p className="container-x py-4 text-center text-sm text-ink-600">{ap.footerText}</p>}
            <Footer />
            <CartDrawer />
            <CompareTray />
            <BackToTop />
          </Providers>
        </CatalogProvider>
      </body>
    </html>
  );
}
