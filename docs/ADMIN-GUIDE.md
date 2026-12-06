# BlankLabels Admin Panel — Complete Guide

Admin URL: **https://blanklabel.vercel.app/admin**

The admin panel is laid out like WordPress + WooCommerce, so anyone who has used the old blanklabels.com wp-admin will
find things in the same places. Each section below explains **what it is**, **why it exists**, and **why it matters**
for the store.

> **Who sees what:** the left menu only shows the sections your role is allowed to use (see *Users → Roles*).
> An Administrator sees everything; a Shop Manager, Editor, etc. sees less.

---

## Top bar (on every admin page)

| Item | What it does | Why it matters |
|---|---|---|
| **View site** | Opens the public storefront in a new tab. | Check your changes the way customers see them. |
| **+ New** | Quick-create a Post, Page, Product, Order, Coupon or User. | Saves clicks for the most common jobs. |
| **"N to ship"** badge | Appears when orders are *paid / processing*. Click → those orders. | The fastest way to see what needs to be packed and shipped today. |
| **"N comments pending"** badge | Comments waiting for approval. | Nothing appears publicly until approved, so these need a look. |
| **Your name (role)** | Edit my profile · Sign out. | Change password, set up 2-factor login. |

---

## 1. Dashboard

**What:** The home screen. Widgets show the last 30 days of sales, recent orders, low-stock products, recent activity,
site-health status, latest posts, and a *Quick draft* box. **Screen options** lets you show/hide widgets and choose
their position.

**Why:** One glance tells you how the store is doing and what needs attention (orders to ship, stock running low,
problems with the site).

**Important because:** It is the early-warning screen — low stock and site-health problems show here before they cost
sales.

---

## 2. Posts (blog)

| Sub-page | What it is |
|---|---|
| **All posts** | List of blog articles / news with status (published, draft, scheduled). |
| **Add new** | Write an article: title, content, featured image, category, tags, SEO title/description, publish date. |
| **Categories** | Groups for posts (e.g. "Label Guides", "News"). |
| **Tags** | Free keywords on posts. |

**Why:** Blog posts (how-to guides, printer setup, label size guides) bring in visitors from Google.

**Important because:** Good articles = free search traffic = more orders. Categories/tags make the blog easy to browse.

---

## 3. Media (Media library)

**What:** Every image and file uploaded to the site — including all product photos (the 189 images imported from
blanklabels.com sit under the `WordPress/YYYY/MM` folders). Filter by type or month; click an item to edit **Title,
Alt text, Caption, Description**, or crop/rotate it. It also shows **where the image is used**.

**Why:** One central place for all pictures so the same file can be reused on many products/pages.

**Important because:**
- **Originals are kept at full quality**; the site automatically makes small/medium/large WebP versions so pages load fast.
- **Alt text** describes the image for blind users and for Google Images (SEO).
- Before deleting an image, check *where it is used* — deleting it removes it from those products.

---

## 4. Pages

**What:** Static pages — About, Contact, Shipping policy, Returns, Privacy policy, Terms, etc. *All pages* lists
them; *Add new* creates one.

**Why:** Information customers need before they buy, and that the law/payment providers require (privacy, terms,
refund policy).

**Important because:** Missing or outdated policy pages hurt trust, can break payment-provider rules, and lose Google
ranking.

---

## 5. Comments

**What:** Comments left on blog posts. Approve, reply, mark as spam, or trash. A red badge shows pending ones.

**Why:** Keeps spam and abuse off the public site.

**Important because:** Unmoderated spam makes the site look abandoned and can get it penalised by Google. Rules for
auto-holding/spamming comments live in *Settings → Discussion*.

---

## 6. Orders

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Orders** | Every order with status (pending, paid, processing, shipped, completed, cancelled, refunded). Filter by date, status, payment method; bulk-change status; print packing slips/invoices. | The daily work list — what to pack, ship, and follow up. |
| **Order detail** (click an order) | Items, customer, addresses, payment, notes, **Refund** (amount, reason, method), **Edit order**. | Fix an address, add a tracking note, refund a customer — all recorded in the order history. |
| **Add order** | Create an order by hand (phone orders, invoices for business customers). | Lets staff sell to customers who don't check out online. |
| **Customers** | Everyone who has bought, with total spent and order count. Click → their orders and most-bought products. | Know your best customers; look up someone's history when they call. |
| **Reports** | Revenue, Orders, Products, Categories, Coupons, Taxes, Stock, Customers, Downloads — any date range, grouped by day/week/month/year, compare periods, **Export CSV**. | Shows what sells, when, and how much — used for buying stock, pricing, and accounting. |

**Important because:** This is where the money is. Order status drives the customer emails (confirmation, shipped,
refunded) and the stock levels.

---

## 7. Products

| Sub-page | What it is | Why it matters |
|---|---|---|
| **All products** | All 88 products with thumbnail, SKU, price, stock, status. Search, filter by category/type/stock, quick-edit, bulk actions. | Main catalogue management screen. |
| **Add new / Edit product** | Name, description, price & sale price (with schedule), SKU, stock, weight/size, **product image + gallery**, categories, tags, attributes/variations (size, colour, quantity), SEO fields, status (draft/published/scheduled). | Everything the customer sees on the product page comes from here. |
| **Categories** | Shop sections (Thermal Rolls, Fanfold, Sheet Labels…) with image, description, display order. | Drives the Shop menu and category pages; good categories help customers and Google. |
| **Tags** | Extra keywords on products. | Helps search and related-product links. |
| **Attributes** | Reusable options like *Colour*, *Core size*, *Pack size* and their terms (White, Blue…). | Needed for products with variations, and for shop filters. |
| **Reviews** | Customer product reviews — approve, reply, add one. Badge shows pending. | Reviews build trust and increase sales. |
| **Inventory** | Stock per product: quantity, safety stock, low-stock threshold, and a log of every stock movement. | Prevents selling items you don't have (overselling) and warns you before you run out. |
| **Import / export** | Upload a CSV of products (with column mapping and an import report) or download all products as CSV. | Bulk price/stock updates in Excel instead of editing 88 products one by one. |

**Important because:** Products are the store. Wrong price, stock, or photo = lost sale or angry customer.

---

## 8. Marketing

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Coupons** | Create discount codes: % or fixed amount, start/expiry dates, minimum spend, usage limits, products/categories allowed. **Bulk-generate** unique single-use codes. | Run promotions, reward customers, recover abandoned carts. |
| **Overview** | Coupon performance (top coupons, discount given, revenue they brought). | Shows which promotions actually make money. |
| **Newsletter** | List of email subscribers; add/import subscribers; **send a newsletter**. | Email is the cheapest way to get repeat orders. |

---

## 9. Appearance

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Customize** | Site-wide look with a live desktop/mobile preview: colours, the announcement bar text + link ("Made in USA – factory-direct prices"), footer text, social links, additional CSS. *Save draft* to try, *Publish* to go live. | Brand consistency and quick promo messages without touching code. |
| **Menus** | Build the top menu (Shop, Shop by Printer, About…) and footer menus; add pages, categories, custom links. | Navigation decides whether customers find products. |
| **Widgets** | Content blocks for the blog sidebar and footer extra area. | Promote offers, categories, newsletter signup. |
| **Homepage builder** | Arrange the homepage sections (hero, featured categories, best sellers, custom content). | The homepage is the first impression — change it for promotions without a developer. |

---

## 10. Users

| Sub-page | What it is | Why it matters |
|---|---|---|
| **All users** | Staff and customer accounts with role. Edit, reset password, delete (with "reassign content to" another user). | Control who can log in. |
| **Add new** | Create a staff or customer account. | Give a new employee access. |
| **Roles** | Roles (Administrator, Shop Manager, Editor, Author, Customer…) and exactly which **capabilities** each has (orders, products, settings, security…). Create custom roles. | **Least access:** a packer only needs Orders; a writer only needs Posts. Limits damage from mistakes or a stolen password. |
| **My profile** | Your name, email, password, **two-factor authentication (2FA)**, recovery codes, application passwords. | 2FA stops anyone who only has your password from getting in. |

---

## 11. Tools

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Overview** | Links to all tools. | — |
| **Import** | Import products (CSV), redirects (CSV), newsletter subscribers, and **WordPress content (WXR export file)** — posts/pages from the old site. | Moving content from the old WordPress site in bulk. |
| **Export** | Download CSVs of products, orders, customers, posts, comments, coupons, subscribers, reviews and the activity log. | Your own copy of your data; for accounting or migrations. |
| **Site health** | Pass/fail checks: database connection, email (Resend), Stripe, cron secret, search indexing allowed, site URL, bot protection (Turnstile), every admin has 2FA, a backup in the last 7 days, no failed scheduled jobs, no stale unpaid orders, all products have descriptions. | Find problems (e.g. emails not sending) before customers complain. |
| **Privacy requests** | Log and handle GDPR/CCPA requests: "export my data" / "delete my data". | Legal requirement in many places; keeps a record that you handled it. |
| **Logs** | Application errors and warnings by level. | First place to look when something goes wrong. |
| **Scheduled actions** | Background jobs (scheduled product publishing, sale start/end, emails, cleanups, backups). Run now / cancel / retry. | If an automatic task fails, you can see and re-run it here. |
| **Maintenance** | **Maintenance mode** (shows a "we'll be back" message to visitors while admins can still work) and database tidy-up tools. | Safely make big changes without customers seeing a half-finished site. |
| **REST API keys** | Keys that let other software (accounting, ERP, shipping apps) read/write store data, with read / write permission. | Connect outside systems. **Keep keys secret; delete unused ones.** |
| **Webhooks** | Automatically send order/product/customer events to another URL (e.g. "order created" → your shipping software), with delivery history. | Automation between the store and other systems. |
| **Trash** | Deleted posts, pages, products, etc. Restore or permanently delete. | Safety net — nothing is gone for good until emptied from here. |

---

## 12. Settings

| Tab | Key settings | Why it matters |
|---|---|---|
| **General** | Site title, tagline, URL, admin email, timezone, date format; **store address**, selling locations, minimum order amount, currency format. | Shows on invoices, emails, and Google; timezone affects order times and reports. |
| **Writing** | Default post category/format. | Convenience for blog writing. |
| **Reading** | What the homepage shows, blog posts per page, feeds, **"discourage search engines"**. | That last box must be **off** on the live site or Google won't list you. |
| **Discussion** | Comment rules: auto-close, threading, moderation words, spam words, link limits. | Automatic spam control. |
| **Media** | Thumbnail / medium / large image sizes, max upload size. | Controls image quality vs. page speed. |
| **Permalinks** | URL structure for posts, categories, tags, products (e.g. `/product/…`). | **Change carefully** — changing URLs breaks Google links unless redirects are added. |
| **Privacy** | Which page is the privacy policy. | Linked at checkout and in the footer; required by law. |
| **Store** | Store-wide shop options. | — |
| **Inventory & products** | Products per page, default sorting, weight/size units, **hold stock at checkout (minutes)**, low/out-of-stock thresholds, stock display, who gets stock alerts. | Stops overselling and alerts you before items run out. |
| **Tax** | Tax based on shipping/billing/store address, prices shown with/without tax, tax classes and rates. | Charging the wrong tax is a legal and money problem. |
| **Shipping** | Ground & expedited price, **free shipping over $X**, remote-state surcharge, same-day dispatch cutoff, delivery days, return window, restocking fee, handling fee, local pickup, shipping classes. | Shipping cost is the #1 reason people abandon carts — and the numbers shown at checkout come from here. |
| **Payments** | Card payment (Stripe), invoice / net terms, check, bank transfer — titles and instructions. | How customers pay you. Card keys are kept on the server, not here. |
| **Accounts & privacy** | Checkout privacy text; auto-delete unpaid/failed/cancelled orders after N days; log retention; anonymise old customer data. | Keeps the database clean and limits how much personal data you hold (privacy law). |
| **Emails** | Every customer/admin email (new order, processing, shipped, refunded, password reset…): recipients, subject, heading, body; sender name/address and look. | These are what customers receive — wording and branding matter. |
| **Advanced** | Which pages are Cart, Checkout, Terms; site notice message. | Checkout breaks if these point to the wrong page. |

---

## 13. SEO

**What:** Search-engine settings for the whole site:
- **Title template** — `%s | BlankLabels.com` means every page title becomes *"Page name | BlankLabels.com"* in Google and browser tabs.
- **Default meta description** — the grey text under your link in Google, used when a page has none of its own.
- **Default social image URL** — the picture shown when the site is shared on Facebook/WhatsApp/LinkedIn.
- **Organization (structured data)** — business name, logo, social profiles; lets Google show your logo and brand panel.
- **Output Organization & WebSite JSON-LD / Product JSON-LD** — hidden data that lets Google show **price and in-stock status** (with SKU and brand) directly in search results.
- **Sitemap** — `sitemap.xml`, the list of all pages Google should crawl.
- **robots.txt** — extra rules for search bots.

**Why:** Controls how BlankLabels looks in Google and on social media.

**Important because:** Most customers find label suppliers through Google. The page currently notes **88 published
products have no custom meta description** — filling those in (in each product's SEO box) and setting a default
description, logo URL and social image are quick wins.

---

## 14. Redirects

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Redirects** | Send an old URL to a new one (301 permanent / 302 temporary); add one by one or import CSV. | Old blanklabels.com links (from Google, emails, other sites) keep working after the move — **protects your Google ranking**. |
| **404 log** | Every URL visitors tried that doesn't exist, how often, with a one-click "redirect to…". | Shows broken links customers are hitting; fix the frequent ones with a redirect. |

---

## 15. Forms

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Forms** | Build forms (quote request, custom labels enquiry, bulk pricing): fields, who gets notified, success message. | Collect leads without a developer. |
| **Submissions** | Everything submitted through those forms. | Follow up on quote requests — these are sales leads. |
| **Contact messages** | Messages from the Contact Us page; badge shows new ones. | Customer questions waiting for an answer. |

---

## 16. Security

| Sub-page | What it is | Why it matters |
|---|---|---|
| **Security** | **Policy** (require 2FA for staff), **blocked IP addresses**, staff accounts and their 2FA status, **Sign out everywhere**, recent failed sign-ins. Sign-in is rate-limited (10 tries per email / 30 per IP per 15 min) and accounts lock after repeated failures. | Stops password-guessing attacks; lets you kick out a lost/stolen session immediately. |
| **Activity log** | Who changed what and when (products, orders, settings, users). | Find out who changed a price or deleted something; accountability. |
| **Backups** | **Create backup now** + list of the last 10 backups (also made on a schedule). Includes products, orders, customers, posts, settings, coupons, etc. Passwords/2FA secrets are never included; **image files are not included** (only their details). | Undo a disaster (bad import, accidental deletes). Download one before big changes. |

---

## 17. Integrations

**What:**
- **Analytics & pixels** — Google Analytics 4 ID, Google Tag Manager container, Meta (Facebook) Pixel ID. Loaded on every page.
- **Connected services** — status of Resend (sends emails), Cloudflare Turnstile (spam/bot protection on forms), payments, etc. Secret keys live in the server environment (Vercel), **never in the database and never shown here**.
- **Developer** — links to REST API keys and the forms endpoint.

**Why:** Connects the store to the outside tools you use to measure and advertise.

**Important because:** Without Analytics/Pixel you can't see where visitors come from or whether ads pay off; without
Resend, order emails don't send.

---

## Quick "what should I check daily / weekly"

- **Daily:** Dashboard · Orders ("to ship") · Contact messages & Form submissions · Pending reviews/comments.
- **Weekly:** Inventory (low stock) · Reports (revenue, top products) · 404 log · Site health.
- **Before big changes:** Security → Backups → *Create backup now*.
- **One-time setup still worth doing:** SEO default description, logo URL, social image; product meta descriptions;
  Analytics/Pixel IDs in Integrations; 2FA for every staff account.
