# BlankLabels.com — website demo

A clickable, responsive, animated frontend demo of the proposed custom store for BlankLabels.com (Charlotte, NC).
It runs entirely on mock data — no production backend, no payments, no third-party calls (fonts are self-hosted by `next/font`).

**Stack:** Next.js 15 (App Router) · TypeScript (strict) · Tailwind CSS v4 · Motion · Radix UI · lucide-react · zustand · react-hook-form + zod · Fuse.js · Embla · sonner

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

```bash
npm run build        # production build (all catalogue pages are statically generated)
npm start
```

Checks: `npx tsc --noEmit` and `npm run lint`.

### Search-engine indexing

The demo is a preview, so by default every page is `noindex` (robots meta, `X-Robots-Tag` header and a `Disallow: /` robots.txt).
Set `DEMO_NOINDEX=false` at build and start time to turn indexing on (for SEO audits or launch).

## Where things live

| Path | What |
| --- | --- |
| `data/*.json` | Catalogue and content: `products.json` (88 products from the client spreadsheet), `categories.json` (8), `printers.json`, `materials.json`, `faqs.json`, `reviews.json`, `news.json`, `account.json`, `site.json` |
| `scripts/import_catalogue.py` → `scripts/normalize-catalogue.mjs` → `scripts/sync-catalogue.mts` | Spreadsheet → `data/products.json` (options in sheets or cases, live-store wording and verified prices) → database |
| `content/*.md` | Policy pages; `{{tokens}}` are filled from `site.json` (shipping/returns values) |
| `lib/data/` | **Data access layer** — the only way components read data |
| `lib/pricing.ts` | Tier pricing: `tierFor`, `unitPrice`, `lineTotal`, `perLabel`, `savingsPct`, `nextTierNudge`, `fromPerLabel`, `cartTotals` |
| `lib/filters.ts` | Facets, filtering, sorting, URL ⇄ filter state, printer-model rule (A5) |
| `lib/search.ts` | Typo-tolerant search (Fuse.js), loaded on first use |
| `lib/schemas.ts` | zod schemas for every form (reusable by the future API) |
| `lib/store/` | zustand stores persisted to localStorage: cart (`bl-cart`), wishlist, compare, account extras |
| `lib/motion.ts` | All animation timings and easings |
| `app/globals.css` | Design tokens (CSS variables) mapped into the Tailwind theme |
| `components/product/ProductVisual.tsx` | Code-drawn SVG for every product (fanfold, roll, sheet, integrated) — no image files |

### Assumptions kept in data (change them there)

- **A1 colours** — tokens in `app/globals.css`. The spec's action orange `#F26B1D` gives 3.0:1 contrast with white text, which fails WCAG AA. CTA and price tokens are darkened to `#B94D0E` (hover `#9E410B`); the original orange stays available as `action-bright` for accents on navy and decorative fills.
- **A2 prices** — every product has `isDemoPrice: true`; products not seen on the live site have `assumed: true`.
- **A3 shipping/returns** — `site.json` (`shippingLabel`, `returnsDays`, `expeditedShipping`).
- **A5 printer compatibility** — `product.printers[]`; 3-inch cores fit Zebra industrial printers only (`fitsModel` in `lib/filters.ts`).
- **A6 colours** — `materials.json` swatches.

## Simulated features

Every simulated result shows a "Demo" indicator.

| Feature | Behaviour | Stored in |
| --- | --- | --- |
| Cart + promo code | Fully working; `WELCOME10` = 10% off | localStorage `bl-cart` |
| Wishlist / compare (up to 4) | Fully working | localStorage `bl-wishlist`, `bl-compare` |
| Checkout | Validation, 1.2 s processing, order number `BL-1xxxxx`, cart cleared | localStorage `demo_orders` |
| Account | Demo customer "Sarah" + 4 past orders (dates relative to today) + demo checkout orders; one-click reorder | `data/account.json` + localStorage |
| Quote / sample / contact / newsletter | Validation, fake delay, reference number (`QTE-`, `SMP-`), payload logged to the console | localStorage `demo_quotes`, `demo_samples`, `demo_contacts`, `demo_newsletter` |
| Artwork upload | File is listed, never uploaded | memory |
| Save printer / auto-replenish | UI only; replenish shows "Coming after approval" | localStorage `bl-account` |
| Reviews | Static demo reviews (`source: "demo"`) | `data/reviews.json` |
| Search | Fuse.js over local data | — |


## Continuity with the live store

Returning customers should recognise their store. These parts deliberately follow blanklabels.com (checked December 2026):

| Area | Live store | Here |
| --- | --- | --- |
| Header | Home · About ▾ (News, Materials & Colors) · Shop ▾ (Fanfold, Integrated, Rolls, Sheet) · My account ▾ (Cart, Checkout, Wishlist, Compare) · Contact Us · "0 Items" | Same items and names; "Shop" and "About" open their pages and their menus. Added: Shop by Printer, Custom Labels, Bulk & Business. Below 1280 px, Home and Bulk & Business move to the logo and the Shop menu (space). |
| Footer | Company / Shop (Login / Register, My Account, Cart, Returns and Refunds, Shipping and Deliveries) / Contact (Address, Phone, E-Mail) | Same columns and link names, plus a Products column. `#contact` anchors still land on the contact details. |
| Product options | A named dropdown per product: **Sheet Quantity** 25 / 50 / 100 / 250 / 500 / 1,000 / 2,000 / 6,000 Sheets, **Case Quantity** 1 Case / 2 Cases / 30 or 60 Cases on a Pallet; then Quantity; then Add to Cart | Same option names, option sets and order of steps, shown as cards with per-label price and savings. Each option has its exact price; the cart line stores the option (`option` = base units) and quantity, and the server prices `option price × quantity`. |
| URLs | `/product/{slug}`, `/shop/category/...`, `/refund_returns`, `/wp-login.php`, `/my-account/...` | Live product slugs kept; old paths 301 to their pages (redirects table + `next.config.ts`). |

Prices for eBay / PayPal Labels and the 2 x 1 direct thermal case are the live prices (`isDemoPrice: false`). The other products' option sets come from the client spreadsheet; their in-between option prices are estimates (`isDemoPrice: true`) until confirmed (plan F-01).
Stock is counted in base units (sheets, stacks, rolls, cases). Migration 3 converts earlier pack-based data, saved carts and order lines.

## Production backend (P0 launch blockers, plan section 4)

The storefront now runs on a real backend inside this Next.js app: Postgres, server-side pricing, stock reservation, Stripe, email, accounts and an admin area.
Copy `.env.example` to `.env.local` and fill it in.

| Plan ID | What | Where |
| --- | --- | --- |
| F-01, F-05, F-06 | Catalogue, product page, tier pricing from Postgres; live stock; prices recalculated on the server | `lib/data`, `lib/server/commerce.ts`, `app/api/stock` |
| F-09 | Cart: instant local cart + server quote (price, promo, stock) + saved cart for signed-in users, merged at login | `lib/store/quote.ts`, `app/api/cart`, `components/cart` |
| F-11, F-12 | Checkout: pending order + atomic stock reservation + Stripe PaymentIntent; paid **only** from the verified webhook | `app/api/checkout`, `app/api/webhooks/stripe`, `lib/server/orders.ts` |
| F-13, F-14 | Sales tax (state rate table, editable) and shipping rules (free threshold, expedited, remote surcharge) | `lib/server/commerce.ts`, `/admin/settings` |
| F-15 | Order confirmation, shipped, verify and reset emails (Resend, or console log without a key) | `lib/server/email.ts` |
| F-16 | Accounts: scrypt hashing, httpOnly session cookie, email verification, reset, lockout, order history, reorder | `app/api/auth`, `app/(auth)`, `components/cart/AccountView.tsx` |
| F-23 | Contact form: stored, emailed to staff, auto-reply, honeypot, rate limit, optional Turnstile | `app/api/forms/contact` |
| F-30 | One source for returns/shipping/dispatch promises, shown on banners, product pages and policy pages | `lib/server/settings.ts`, `/admin/settings` |
| F-33, F-34, F-35 | Metadata and sitemap from the database; redirects table; indexing allowed only with `SITE_ENV=production` | `app/[...slug]`, `lib/config.ts`, `next.config.ts` |
| F-38, F-39 | Admin: dashboard, orders (ship, refund, cancel), inventory ledger, products and tiers, promos, messages, redirects, settings | `app/admin` |
| F-42 | CSP and security headers, origin check on mutations, Postgres rate limits, zod on every body, RBAC re-checked in every admin page and action, audit log | `next.config.ts`, `lib/server/http.ts`, `lib/server/auth.ts` |

### Overselling (two buyers, one unit)

Checkout reserves stock with a single conditional `UPDATE inventory SET reserved = reserved + n WHERE on_hand - reserved - safety >= n`; the second buyer matches zero rows and is told it just sold out.
Reservations last 30 minutes (`/api/cron/expire` frees abandoned ones). A payment that lands after its reservation expired is re-checked against free stock; if it is gone the order is auto-refunded and flagged. A database `CHECK (reserved <= on_hand)` is the last line of defence.
Run `npm run test:stock` (uses `DATABASE_URL` if set).

### Database

Set `DATABASE_URL` to a Postgres connection string; migrations (`lib/server/migrations.ts`) run automatically and an empty database is seeded with the catalogue, promo codes and redirects.
Without `DATABASE_URL`, development uses an in-memory embedded Postgres (data is lost on restart; a dev admin login is printed to the console). Production refuses to start without it.
In production seed stock is 0: import real stock from the admin Inventory page (or set `SEED_STOCK`).

### Not done yet (not P0, or needs your decision/accounts)

Two-factor auth for staff, PayPal, AvaTax/Stripe Tax, ShipStation, address validation, CSV product import, product image management, real quote/sample forms and reviews (P1+), the exact list of live 404 redirects (needs Search Console), and client sign-off on the policy values.

## Swapping in the real backend

Components never import JSON. They call the async functions in `lib/data/index.ts` (catalogue, content, search) and `lib/data/actions.ts` (simulated submits, re-exported from the index). Each function already returns a Promise, so replacing its body with a `fetch()` to the commerce API needs no component changes:

| Function | Today | After approval |
| --- | --- | --- |
| `getCategories`, `getCategoryBySlugPath`, `getProducts`, `getProductBySlug`, `getRelatedProducts`, `getAllProducts` | `data/*.json` | Commerce API (Medusa or custom Node + PostgreSQL), ISR revalidation |
| `searchCatalog` | Fuse.js | Algolia / Meilisearch |
| `getFaqs`, `getNews`, `getNewsArticle`, `getMaterials`, `getSiteConfig`, `lib/data/policies.ts` | JSON / Markdown | Headless CMS |
| `getReviews` | JSON | Judge.me / Trustpilot |
| `placeOrder` | localStorage | Server action → Stripe / PayPal, shipping rates, tax |
| `submitQuote`, `submitSample`, `submitContact` | localStorage + console | API route → CRM / helpdesk + email; artwork to S3/R2 |
| `subscribeNewsletter` | Returns `WELCOME10` | Klaviyo |
| `getDemoAccount` | `account.json` + localStorage | Auth + orders API |

## Quality notes (last run)

- `npm run build` and type-check pass with zero errors; 53 routes prerendered.
- Homepage first-load JS: 194 KB gzip (forms, search engine, animation features and toasts are loaded on demand).
- Lighthouse mobile (`DEMO_NOINDEX=false`, local production server):

  | Page | Performance | Accessibility | Best Practices | SEO | CLS |
  | --- | --- | --- | --- | --- | --- |
  | Home | 94 | 100 | 100 | 100 | 0 |
  | Category (Direct Thermal Fanfold) | 94 | 100 | 100 | 100 | 0 |
  | Product (4x6 DT Fanfold 500) | 94 | 100 | 100 | 100 | 0 |

  Simulated LCP is 3.0 s. The observed first paint and LCP happen together at ~0.15 s. The simulated figure is higher because it counts the JS chunks a localhost server delivers before first paint. With DevTools throttling, LCP is 1.7–2.2 s. Re-check on the deployed preview.
- No horizontal scroll at 390 px on any route; journeys J1–J7 were exercised in the browser.
