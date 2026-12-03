import { TermsManager } from "@/components/admin/TermsManager";
import { requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("products");
  return <TermsManager tax="product_tag" base="/admin/products/tags" title="Product tags" user={user} sp={await searchParams} hierarchical={false} />;
}
