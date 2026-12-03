/** Declarative admin settings screens (WordPress Settings + WooCommerce Settings). Field names are "<settingsKey>.<prop>". */
export type FieldType = "text" | "textarea" | "email" | "url" | "number" | "money" | "bool" | "select" | "list" | "rates";
export interface SField { name: string; label: string; type: FieldType; hint?: string; options?: { value: string; label: string }[]; min?: number; max?: number; wide?: boolean }
export interface SSection { title?: string; intro?: string; fields: SField[] }
export interface SGroup { slug: string; title: string; intro?: string; sections: SSection[] }

const yn = (name: string, label: string, hint?: string): SField => ({ name, label, type: "bool", hint });
const opts = (...a: [string, string][]) => a.map(([value, label]) => ({ value, label }));

/** Defaults for the settings keys not already defined in lib/server/config.ts / settings.ts. */
export const EXTRA_DEFAULTS: Record<string, Record<string, unknown>> = {
  store: { name: "BlankLabels.com", address: "3700 Rose Lake Drive", city: "Charlotte", state: "NC", zip: "28217", country: "US", phone: "", currencyPos: "left", thousandSep: ",", decimalSep: ".", decimals: 2, sellTo: "US", minOrderCents: 0, guestCheckout: true, couponsEnabled: true, calcCoupons: true },
  products: { weightUnit: "lb", dimUnit: "in", reviewsEnabled: true, reviewsVerifiedOnly: false, ratingsEnabled: true, shopPageSize: 24, defaultSort: "popular", stockFormat: "always", lowStockDefault: 10, outOfStockThreshold: 0, hideOutOfStock: false, notifyLow: true, notifyOut: true, notifyEmail: "" },
  taxcfg: { enabled: true, pricesIncludeTax: false, basedOn: "shipping", displayShop: "excl", displayCart: "excl", roundAtSubtotal: false, classes: "Standard\nReduced rate\nZero rate" },
  shipcfg: { enabled: true, handlingCents: 0, pickupEnabled: false, pickupAddress: "", pickupTitle: "Local pickup", classes: "", hideUntilAddress: false, debug: false },
  payments: { stripeEnabled: true, stripeTitle: "Credit / debit card", invoiceEnabled: false, invoiceTitle: "Invoice (net terms)", invoiceNote: "", checkEnabled: false, checkInstructions: "", bankEnabled: false, bankInstructions: "", testMode: true, authorizeOnly: false },
  accounts: { guestCheckout: true, retainPendingDays: 7, retainFailedDays: 30, retainCancelledDays: 60, retainLogsDays: 90, erasePersonalDays: 0, checkoutPrivacyText: "Your personal data is used to process your order and as described in our privacy policy.", registrationPrivacyText: "" },
  advanced: { cartPageId: "", checkoutPageId: "", accountPageId: "", termsPageId: "", endpointOrderPay: "order-pay", restApi: true, webhooksEnabled: true, trackingEnabled: true, allowTracking: false, maintenance: false, maintenanceMessage: "We'll be back shortly.", forceSsl: true },
};

export const GROUPS: SGroup[] = [
  { slug: "", title: "General", sections: [
    { title: "Site", fields: [
      { name: "general.siteTitle", label: "Site title", type: "text" },
      { name: "general.tagline", label: "Tagline", type: "text", hint: "A few words describing the site." },
      { name: "general.siteUrl", label: "Site address (URL)", type: "url" },
      { name: "general.adminEmail", label: "Administration email", type: "email", hint: "Used for admin notices (new orders, low stock) when no other recipient is set." },
      { name: "general.language", label: "Site language", type: "select", options: opts(["en_US", "English (United States)"], ["en_GB", "English (UK)"], ["es_ES", "Español"], ["fr_FR", "Français"]) },
      { name: "general.timezone", label: "Timezone", type: "select", options: opts(["America/New_York", "New York (ET)"], ["America/Chicago", "Chicago (CT)"], ["America/Denver", "Denver (MT)"], ["America/Los_Angeles", "Los Angeles (PT)"], ["UTC", "UTC"]) },
      { name: "general.dateFormat", label: "Date format", type: "select", options: opts(["MMM d, yyyy", "Dec 3, 2026"], ["yyyy-MM-dd", "2026-12-03"], ["MM/dd/yyyy", "12/03/2026"], ["d MMMM yyyy", "3 December 2026"]) },
      { name: "general.timeFormat", label: "Time format", type: "select", options: opts(["h:mm a", "3:04 pm"], ["HH:mm", "15:04"]) },
      { name: "general.weekStartsOn", label: "Week starts on", type: "select", options: opts(["0", "Sunday"], ["1", "Monday"], ["6", "Saturday"]) },
    ] },
    { title: "Store address", fields: [
      { name: "store.name", label: "Store name", type: "text" },
      { name: "store.address", label: "Address", type: "text" },
      { name: "store.city", label: "City", type: "text" },
      { name: "store.state", label: "State", type: "text" },
      { name: "store.zip", label: "ZIP", type: "text" },
      { name: "store.country", label: "Country", type: "text" },
      { name: "store.phone", label: "Phone", type: "text" },
      { name: "store.sellTo", label: "Selling location(s)", type: "text", hint: "Comma-separated country codes. Checkout currently serves US addresses." },
      { name: "store.minOrderCents", label: "Minimum order amount", type: "money", hint: "0 = no minimum." },
    ] },
    { title: "Currency", fields: [
      { name: "store.currencyPos", label: "Currency position", type: "select", options: opts(["left", "Left ($99.99)"], ["right", "Right (99.99$)"], ["left_space", "Left with space ($ 99.99)"]) },
      { name: "store.thousandSep", label: "Thousand separator", type: "text" },
      { name: "store.decimalSep", label: "Decimal separator", type: "text" },
      { name: "store.decimals", label: "Number of decimals", type: "number", min: 0, max: 4 },
      yn("store.guestCheckout", "Allow guest checkout", "This store has no customer accounts: guest checkout stays on."),
      yn("store.couponsEnabled", "Enable coupons"),
      yn("store.calcCoupons", "Calculate coupon discounts sequentially"),
    ] },
  ] },
  { slug: "writing", title: "Writing", sections: [{ fields: [
    { name: "writing.defaultPostCategory", label: "Default post category (ID)", type: "number", min: 0 },
    { name: "writing.defaultFormat", label: "Default post format", type: "select", options: opts(["standard", "Standard"], ["aside", "Aside"], ["gallery", "Gallery"], ["link", "Link"]) },
  ] }] },
  { slug: "reading", title: "Reading", sections: [{ fields: [
    { name: "reading.homepage", label: "Your homepage displays", type: "select", options: opts(["default", "The store homepage"], ["page", "A static page"]), hint: "Choose “A static page” to publish a Page from Pages as the homepage." },
    { name: "reading.homepageId", label: "Homepage (page ID)", type: "number", min: 0 },
    { name: "reading.postsPageId", label: "Posts page (page ID)", type: "number", min: 0 },
    { name: "reading.postsPerPage", label: "Blog pages show at most", type: "number", min: 1, max: 100 },
    { name: "reading.feedItems", label: "Syndication feeds show the most recent", type: "number", min: 1, max: 100 },
    yn("reading.feedFull", "Show full text in feeds"),
    yn("reading.discourage", "Discourage search engines from indexing this site", "Adds noindex and blocks crawlers in robots.txt."),
  ] }] },
  { slug: "discussion", title: "Discussion", sections: [
    { title: "Defaults", fields: [
      yn("discussion.allowComments", "Allow people to submit comments on new posts"),
      yn("discussion.requireNameEmail", "Comment author must fill out name and email"),
      { name: "discussion.closeAfterDays", label: "Automatically close comments after (days)", type: "number", min: 0, hint: "0 = never." },
      { name: "discussion.threadDepth", label: "Enable threaded comments, up to levels", type: "number", min: 1, max: 10 },
      { name: "discussion.perPage", label: "Comments per page", type: "number", min: 1, max: 200 },
      yn("discussion.avatars", "Show avatars"),
    ] },
    { title: "Email me when", fields: [yn("discussion.emailOnComment", "Anyone posts a comment"), yn("discussion.emailOnHeld", "A comment is held for moderation")] },
    { title: "Moderation", fields: [
      yn("discussion.approvedAuthorRule", "Comment author must have a previously approved comment"),
      { name: "discussion.holdLinks", label: "Hold a comment in the queue if it contains this many links", type: "number", min: 0 },
      { name: "discussion.moderationKeywords", label: "Comment moderation words (one per line)", type: "textarea", wide: true },
      { name: "discussion.blocklist", label: "Disallowed words → spam (one per line)", type: "textarea", wide: true },
    ] },
  ] },
  { slug: "media", title: "Media", sections: [{ fields: [
    { name: "media.thumb", label: "Thumbnail size (px)", type: "number", min: 20, max: 2000 },
    yn("media.cropThumb", "Crop thumbnails to exact dimensions"),
    { name: "media.medium", label: "Medium size (max px)", type: "number", min: 50, max: 4000 },
    { name: "media.large", label: "Large size (max px)", type: "number", min: 100, max: 6000 },
    yn("media.byMonth", "Organize my uploads into month-based folders"),
    { name: "media.maxMb", label: "Maximum upload size (MB)", type: "number", min: 1, max: 25 },
  ] }] },
  { slug: "permalinks", title: "Permalinks", sections: [{ intro: "Applies to blog posts and archives. Existing links keep working through Redirects.", fields: [
    { name: "permalink.posts", label: "Post URL structure", type: "select", options: opts(["name", "Post name (/blog/sample-post)"], ["date", "Day and name (/2026/12/03/sample-post)"], ["plain", "Plain (/?p=123)"]) },
    { name: "permalink.categoryBase", label: "Category base", type: "text" },
    { name: "permalink.tagBase", label: "Tag base", type: "text" },
    { name: "permalink.productBase", label: "Product base", type: "text" },
    { name: "permalink.productCategoryBase", label: "Product category base", type: "text" },
  ] }] },
  { slug: "privacy", title: "Privacy", sections: [{ fields: [
    { name: "privacy.policyPageId", label: "Privacy policy page (page ID)", type: "number", min: 0 },
  ] }] },
  { slug: "store/inventory", title: "Inventory & products", sections: [
    { title: "Products", fields: [
      { name: "products.shopPageSize", label: "Products per page", type: "number", min: 4, max: 100 },
      { name: "products.defaultSort", label: "Default sorting", type: "select", options: opts(["popular", "Popularity"], ["newest", "Newest"], ["price", "Price: low to high"], ["price-desc", "Price: high to low"]) },
      { name: "products.weightUnit", label: "Weight unit", type: "select", options: opts(["lb", "lb"], ["oz", "oz"], ["kg", "kg"], ["g", "g"]) },
      { name: "products.dimUnit", label: "Dimensions unit", type: "select", options: opts(["in", "in"], ["cm", "cm"], ["mm", "mm"]) },
      yn("products.reviewsEnabled", "Enable product reviews"),
      yn("products.ratingsEnabled", "Enable star ratings on reviews"),
      yn("products.reviewsVerifiedOnly", "Reviews can only be left by verified owners"),
    ] },
    { title: "Inventory", fields: [
      { name: "inventory.reservationMinutes", label: "Hold stock (minutes) at checkout", type: "number", min: 5, max: 1440, hint: "Unpaid orders release stock after this time." },
      { name: "products.lowStockDefault", label: "Low stock threshold", type: "number", min: 0 },
      { name: "products.outOfStockThreshold", label: "Out of stock threshold", type: "number", min: 0 },
      yn("products.hideOutOfStock", "Hide out of stock items from the catalog"),
      { name: "products.stockFormat", label: "Stock display format", type: "select", options: opts(["always", "Always show quantity"], ["low", "Only when low"], ["never", "Never show quantity"]) },
      yn("products.notifyLow", "Low stock notifications"),
      yn("products.notifyOut", "Out of stock notifications"),
      { name: "products.notifyEmail", label: "Notification recipient(s)", type: "email" },
    ] },
  ] },
  { slug: "store/tax", title: "Tax", sections: [
    { fields: [
      yn("taxcfg.enabled", "Enable taxes"),
      yn("taxcfg.pricesIncludeTax", "Prices entered with tax included"),
      { name: "taxcfg.basedOn", label: "Calculate tax based on", type: "select", options: opts(["shipping", "Customer shipping address"], ["billing", "Customer billing address"], ["store", "Store address"]) },
      { name: "taxcfg.displayShop", label: "Display prices in the shop", type: "select", options: opts(["excl", "Excluding tax"], ["incl", "Including tax"]) },
      { name: "taxcfg.displayCart", label: "Display prices in cart and checkout", type: "select", options: opts(["excl", "Excluding tax"], ["incl", "Including tax"]) },
      yn("taxcfg.roundAtSubtotal", "Round tax at subtotal level instead of per line"),
      yn("tax.shippingTaxable", "Shipping is taxable"),
      { name: "taxcfg.classes", label: "Additional tax classes (one per line)", type: "textarea", wide: true },
    ] },
    { title: "Standard rates", intro: "One per line as STATE=percent (e.g. NC=7.25). States not listed are charged 0%. The checkout uses these rates.", fields: [
      { name: "tax.rates", label: "Rates", type: "rates", wide: true, hint: "Not tax advice: confirm nexus states with your accountant. Paste a CSV of STATE,percent lines to import many at once." },
    ] },
  ] },
  { slug: "store/shipping", title: "Shipping", sections: [
    { title: "Rates (used at checkout)", fields: [
      { name: "shipping.groundCents", label: "Ground shipping price", type: "money" },
      { name: "shipping.freeGroundMinCents", label: "Free ground shipping over", type: "money", hint: "0 = ground is always free." },
      { name: "shipping.expeditedCents", label: "Expedited shipping price", type: "money" },
      { name: "shipping.remoteStates", label: "Remote zones (state codes)", type: "list", hint: "Comma-separated: AK, HI, PR…" },
      { name: "shipping.remoteSurchargeCents", label: "Remote zone surcharge", type: "money" },
    ] },
    { title: "Delivery promises (shown on the site)", fields: [
      { name: "policy.dispatchCutoff", label: "Same-day dispatch cutoff", type: "text" },
      { name: "policy.groundDays", label: "Ground delivery days", type: "text" },
      { name: "policy.expeditedDays", label: "Expedited delivery days", type: "text" },
      { name: "policy.returnsDays", label: "Return window (days)", type: "number", min: 0 },
      { name: "policy.restockingFeePct", label: "Restocking fee %", type: "number", min: 0, max: 100 },
      yn("policy.returnLabelPrepaid", "Return label is prepaid"),
    ] },
    { title: "Options", fields: [
      yn("shipcfg.enabled", "Enable shipping"),
      { name: "shipcfg.handlingCents", label: "Handling fee per order", type: "money" },
      yn("shipcfg.pickupEnabled", "Offer local pickup"),
      { name: "shipcfg.pickupTitle", label: "Pickup label", type: "text" },
      { name: "shipcfg.pickupAddress", label: "Pickup address", type: "textarea", wide: true },
      { name: "shipcfg.classes", label: "Shipping classes (one per line)", type: "textarea", wide: true },
      yn("shipcfg.hideUntilAddress", "Hide shipping costs until an address is entered"),
    ] },
  ] },
  { slug: "store/payments", title: "Payments", sections: [{ intro: "Card payments run through Stripe (API keys are server environment variables, never stored here). Other methods are recorded on manual orders.", fields: [
    yn("payments.stripeEnabled", "Enable card payments (Stripe)"),
    { name: "payments.stripeTitle", label: "Card payment title", type: "text" },
    yn("payments.testMode", "Test mode (use Stripe test keys)"),
    yn("payments.authorizeOnly", "Authorize only, capture later"),
    yn("payments.invoiceEnabled", "Enable invoice / net terms (manual orders)"),
    { name: "payments.invoiceTitle", label: "Invoice title", type: "text" },
    { name: "payments.invoiceNote", label: "Invoice instructions", type: "textarea", wide: true },
    yn("payments.checkEnabled", "Enable check payments"),
    { name: "payments.checkInstructions", label: "Check instructions", type: "textarea", wide: true },
    yn("payments.bankEnabled", "Enable bank transfer"),
    { name: "payments.bankInstructions", label: "Bank details", type: "textarea", wide: true },
  ] }] },
  { slug: "store/accounts", title: "Accounts & privacy", sections: [{ intro: "This store uses guest checkout only. These rules control how long personal data is kept (run daily by the scheduled job).", fields: [
    { name: "accounts.checkoutPrivacyText", label: "Checkout privacy policy text", type: "textarea", wide: true },
    { name: "accounts.retainPendingDays", label: "Delete unpaid orders after (days)", type: "number", min: 0, hint: "0 = keep." },
    { name: "accounts.retainFailedDays", label: "Delete failed orders after (days)", type: "number", min: 0 },
    { name: "accounts.retainCancelledDays", label: "Delete cancelled orders after (days)", type: "number", min: 0 },
    { name: "accounts.retainLogsDays", label: "Keep app logs for (days)", type: "number", min: 0 },
    { name: "accounts.erasePersonalDays", label: "Anonymise customer details on completed orders after (days)", type: "number", min: 0, hint: "0 = keep. Totals and items are kept." },
  ] }] },
  { slug: "store/advanced", title: "Advanced", sections: [
    { title: "Page setup", fields: [
      { name: "advanced.cartPageId", label: "Cart page", type: "text" },
      { name: "advanced.checkoutPageId", label: "Checkout page", type: "text" },
      { name: "advanced.termsPageId", label: "Terms and conditions page", type: "text" },
    ] },
    { title: "Features", fields: [
      yn("advanced.restApi", "Enable the REST API"),
      yn("advanced.webhooksEnabled", "Enable webhooks"),
      yn("advanced.forceSsl", "Force HTTPS in production"),
    ] },
    { title: "Maintenance mode", fields: [
      yn("advanced.maintenance", "Show a maintenance page to visitors (staff can still use /admin)"),
      { name: "advanced.maintenanceMessage", label: "Message", type: "textarea", wide: true },
    ] },
  ] },
];
