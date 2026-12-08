import Link from "next/link";
import { UsFlag } from "@/components/ui/UsFlag";
import { CreditCard, Mail, MapPin, Phone, Smartphone, Wallet } from "lucide-react";
import { LazyNewsletterForm } from "@/components/forms/LazyForms";
import { getCategories, getSiteConfig } from "@/lib/data";
import { categoryHref } from "@/lib/data/categories";
import { FOOTER_COMPANY, FOOTER_SHOP } from "@/lib/nav";
import { Logo } from "./Logo";

const colCls = "lg:border-l lg:border-dashed lg:border-white/15 lg:pl-8";

function ColTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-sm font-semibold tracking-[0.12em] uppercase" style={{ color: "rgb(255 255 255 / .6)" }}>
      {children}
    </h2>
  );
}

function LinkList({ links }: { links: { label: string; href: string }[] }) {
  return (
    <ul className="mt-4 space-y-2.5">
      {links.map((l) => (
        <li key={l.href + l.label}>
          <Link href={l.href} className="link-underline text-[15px] text-white/85 hover:text-white">
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Columns and link names follow the live store (Company / Shop / Contact) so returning customers find them; Products is new. */
export async function Footer() {
  const [site, categories] = await Promise.all([getSiteConfig(), getCategories()]);
  const leaves = categories.filter((c) => !c.isGroup);
  const addressLine = `${site.address.line1}, ${site.address.city}, ${site.address.state} ${site.address.zip}`;

  return (
    <footer className="bg-navy-900 text-white">
      {/* Newsletter band */}
      <section aria-labelledby="newsletter-title" className="border-b border-white/10">
        <div className="container-x flex flex-col gap-6 py-12 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="newsletter-title" className="text-h2 text-white">
              Get 10% off your first order
            </h2>
            <p className="mt-2 text-white/70">Label tips, restock reminders and member-only pricing. No spam.</p>
          </div>
          <LazyNewsletterForm />
        </div>
      </section>

      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr_1fr] lg:gap-8">
        <div>
          <Logo invert />
          <p className="mt-4 max-w-xs text-[15px] text-white/75">
            Quality blank and printed labels, made in the USA to help your business grow.
          </p>
        </div>

        <div className={colCls}>
          <ColTitle>Company</ColTitle>
          <LinkList links={FOOTER_COMPANY} />
        </div>

        <div className={colCls}>
          <ColTitle>Shop</ColTitle>
          <LinkList links={FOOTER_SHOP} />
        </div>

        {/* id="contact": the live store's "Contact Us" menu item pointed at #contact */}
        <div id="contact" className={`${colCls} scroll-mt-24`}>
          <ColTitle>Contact</ColTitle>
          <address className="mt-4 space-y-4 text-[15px] text-white/85 not-italic">
            <div>
              <p className="text-xs font-semibold tracking-wide text-white/60 uppercase">Address</p>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLine)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 flex gap-2.5 hover:text-white"
              >
                <MapPin aria-hidden className="mt-1 size-4 shrink-0 text-white/60" />
                <span>
                  {site.name}
                  <br />
                  {site.address.line1}
                  <br />
                  {site.address.city}, {site.address.state} {site.address.zip}
                  <br />
                  {site.address.country}
                  <span className="sr-only"> (opens Google Maps)</span>
                </span>
              </a>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-white/60 uppercase">Phone</p>
              <a href={site.phoneHref} className="mt-1 flex items-center gap-2.5 hover:text-white">
                <Phone aria-hidden className="size-4 text-white/60" />
                {site.phone}
              </a>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-white/60 uppercase">E-Mail</p>
              <a href={`mailto:${site.email}`} className="mt-1 flex items-center gap-2.5 hover:text-white">
                <Mail aria-hidden className="size-4 text-white/60" />
                {site.email}
              </a>
            </div>
          </address>
        </div>

        <div className={colCls}>
          <ColTitle>Products</ColTitle>
          <LinkList links={[{ label: "All products", href: "/shop" }, ...leaves.map((c) => ({ label: c.name, href: categoryHref(c) }))]} />
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-4 py-6 text-sm text-white/65 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {site.name}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-2" aria-label="Accepted payment methods">
            {[
              { icon: CreditCard, label: "Cards", color: "text-[#FBBF24]" },
              { icon: Wallet, label: "PayPal", color: "text-[#4FB3FF]" },
              { icon: Smartphone, label: "Apple Pay", color: "text-white" },
              { icon: Smartphone, label: "Google Pay", color: "text-[#4ADE80]" },
            ].map(({ icon: Icon, label, color }) => (
              <span key={label} className="inline-flex h-7 items-center gap-1.5 rounded-[6px] bg-white/10 px-2 text-xs font-medium text-white/85">
                <Icon aria-hidden className={`size-3.5 ${color}`} />
                {label}
              </span>
            ))}
            <span className="ml-1 inline-flex h-7 items-center gap-1.5 rounded-full bg-teal-600 px-3 text-xs font-semibold text-white">
              <UsFlag className="h-3" />
              Made in USA
            </span>
          </div>
        </div>
        <div aria-hidden className="barcode-stripe h-3 text-white/[0.07]" />
      </div>
    </footer>
  );
}
