import { PostEditor } from "@/components/admin/posts";
import type { SP } from "@/lib/server/kit";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  return <PostEditor type="post" sp={await searchParams} />;
}
