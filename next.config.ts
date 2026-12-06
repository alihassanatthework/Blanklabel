import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const noindex = process.env.SITE_ENV !== "production" || process.env.DEMO_NOINDEX === "true";

// Stripe-hosted fields need these origins. 'unsafe-inline' is required by Next.js inline bootstrap scripts without a nonce setup.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://js.stripe.com https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.stripe.com",
  "font-src 'self' data:",
  "connect-src 'self' https://api.stripe.com https://challenges.cloudflare.com",
  "frame-src https://js.stripe.com https://hooks.stripe.com https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  // Embedded dev database (used only when DATABASE_URL is unset) must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  // Review photos are shrunk in the browser before upload; this leaves room for up to 4 of them (Vercel caps requests at 4.5 MB).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async redirects() {
    // Fixed legacy WordPress / WooCommerce patterns. Per-URL redirects live in the database (/admin/redirects).
    return [
      // WordPress categories that have no products here.
      { source: "/shop/category/:c(featured-products|thermal-transfer-ribbons|uncategorized)/:rest*", destination: "/shop", permanent: true },
      { source: "/shop/category/:path*", destination: "/shop/:path*", permanent: true },
      // Customer accounts were removed; staff sign in at /login.
      { source: "/account", destination: "/", permanent: false },
      { source: "/register", destination: "/", permanent: false },
      { source: "/verify-email", destination: "/", permanent: false },
    ];
  },
  async headers() {
    const security = [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://js.stripe.com\")" },
      ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
      ...(noindex ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
    ];
    return [
      { source: "/:path*", headers: security },
      // Private pages are never indexed, even at launch.
      { source: "/(admin|account|checkout|cart|login|register|api)/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
