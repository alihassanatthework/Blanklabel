import { BlockEditor } from "@/components/admin/BlockEditor";
import { Card, Notice, PageHead, btn } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import type { Block } from "@/lib/blocks";
import { cfg } from "@/lib/server/config";
import type { SP } from "@/lib/server/kit";
import { saveWidgets } from "../actions";

export default async function Widgets({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("appearance");
  const sp = await searchParams;
  const w = await cfg("widgets", { blog_sidebar: [], footer_extra: [] } as Record<string, Block[]>);
  return (
    <div>
      <PageHead title="Widgets" />
      <Notice sp={sp} />
      <form action={saveWidgets} className="grid max-w-3xl gap-5">
        <Card title="Blog sidebar"><p className="mb-2 text-sm text-ink-600">Shown beside blog posts.</p><BlockEditor name="blog_sidebar" initial={w.blog_sidebar ?? []} allowHtml={false} /></Card>
        <Card title="Footer extra"><p className="mb-2 text-sm text-ink-600">Shown above the site footer on blog pages.</p><BlockEditor name="footer_extra" initial={w.footer_extra ?? []} allowHtml={false} /></Card>
        <div><button className={btn}>Save widgets</button></div>
      </form>
    </div>
  );
}
