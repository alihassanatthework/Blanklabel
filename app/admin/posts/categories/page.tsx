import { TermsManager } from "@/components/admin/TermsManager";
import { requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("edit_others_posts");
  return <TermsManager tax="post_category" base="/admin/posts/categories" title="Categories" user={user} sp={await searchParams} hierarchical={true} />;
}
