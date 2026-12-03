import { TermsManager } from "@/components/admin/TermsManager";
import { requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("products");
  return <TermsManager tax="attribute" base="/admin/products/attributes" title="Attributes" user={user} sp={await searchParams} extra="type" count="(select count(*) from terms c where c.taxonomy = 'attr_term' and c.parent_id = t.id)" linkToTerms={(t) => `/admin/products/attributes/${t.id}`} />;
}
