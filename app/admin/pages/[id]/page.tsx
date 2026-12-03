import { notFound } from "next/navigation";
import { PostEditor } from "@/components/admin/posts";
import type { SP } from "@/lib/server/kit";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  return <PostEditor type="page" id={id} sp={await searchParams} />;
}
