import { TermsManager } from "@/components/admin/TermsManager";
import { requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("edit_others_posts");
  return <TermsManager tax="post_tag" base="/admin/posts/tags" title="Tags" user={user} sp={await searchParams} hierarchical={false} />;
}
