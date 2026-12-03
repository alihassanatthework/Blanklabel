import { redirectOrNotFound } from "@/lib/server/redirects";

// Only reached for paths no real route matches: look the path up in the redirects table (plan F-34), else 404.
export const dynamic = "force-dynamic";

export default async function LegacyRedirect({ params }: { params: Promise<{ slug: string[] }> }) {
  const path = "/" + (await params).slug.map((s) => decodeURIComponent(s)).join("/");
  return redirectOrNotFound(path);
}
