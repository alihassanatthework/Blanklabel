import { Customizer } from "@/components/admin/Customizer";
import { Notice, PageHead } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getAppearanceDraft } from "@/lib/server/appearance";
import { getDb } from "@/lib/server/db";
import type { SP } from "@/lib/server/kit";

export default async function Customize({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("appearance");
  const sp = await searchParams;
  const has = (await (await getDb()).query("select 1 from settings where key = 'appearance_draft'")).rows.length > 0;
  return (
    <div>
      <PageHead title="Customize" />
      <Notice sp={sp} />
      <Customizer draft={await getAppearanceDraft()} hasDraft={has} />
    </div>
  );
}
