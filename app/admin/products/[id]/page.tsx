import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, PageHead, btnGhost } from "@/components/admin/kit";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";
import { termNames, type AdminProduct } from "@/lib/server/products";
import type { Product } from "@/types";
import { duplicateProduct } from "../actions";

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("products");
  const { id } = await params;
  const db = await getDb();
  const r = (await db.query<{ data: Product; admin: AdminProduct; status: string; publish_at: Date | null; sku: string }>("select data, admin, status, publish_at, sku from products where id = $1", [id])).rows[0];
  if (!r) notFound();
  const inv = (await db.query<{ on_hand: number; low: number }>("select on_hand, low_stock_threshold as low from inventory where sku = $1", [r.sku])).rows[0];
  return (
    <div>
      <PageHead title={`Edit product`} add={{ href: "/admin/products/new" }}>
        <Link href={`/product/${r.data.slug}`} target="_blank" className={btnGhost + " inline-flex items-center"}>View</Link>
        <form action={duplicateProduct}><input type="hidden" name="id" value={id} /><button className={btnGhost}>Duplicate</button></form>
      </PageHead>
      <Notice sp={await searchParams} />
      <ProductForm id={id} p={r.data} admin={r.admin} status={r.status} publishAt={r.publish_at?.toISOString()} stock={inv?.on_hand} lowStock={inv?.low} tags={await termNames("product", id, "product_tag")} />
    </div>
  );
}
