import { Notice, PageHead } from "@/components/admin/kit";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";

export default async function NewProduct({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("products");
  return (
    <div>
      <PageHead title="Add new product" />
      <Notice sp={await searchParams} />
      <ProductForm />
    </div>
  );
}
