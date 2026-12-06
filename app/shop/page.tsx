import type { Metadata } from "next";
import { ListingHeader } from "@/components/listing/ListingHeader";
import { ProductListing } from "@/components/listing/ProductListing";
import { getProducts } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Shop Blank Labels: Thermal, Fanfold & Sheet",
  description:
    "Shop every blank label size: 4x6 shipping, thermal rolls, fanfold, integrated and sheet labels. Filter by printer and size. Made in USA, free shipping.",
  path: "/shop",
});

export default async function ShopPage() {
  const initial = await getProducts();
  return (
    <>
      <ListingHeader
        crumbs={[{ label: "Home", href: "/" }, { label: "Shop" }]}
        title="Shop all labels"
        intro="Every label we make, with printer compatibility and the real per-label price. Filter by printer, size or material."
      />
      <div className="container-x py-8 lg:py-10">
        <ProductListing initial={initial} />
      </div>
    </>
  );
}
