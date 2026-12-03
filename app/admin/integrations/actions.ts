"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { APPEARANCE_DEFAULTS, getAppearance, idOnly } from "@/lib/server/appearance";
import { saveCfg } from "@/lib/server/config";
import { audit } from "@/lib/server/http";
import { flash, str } from "@/lib/server/kit";

export async function saveIntegrations(fd: FormData) {
  const user = await requireStaff("settings");
  const cur = await getAppearance();
  const ids = { ga4: idOnly(str(fd, "ga4", 30)), gtm: idOnly(str(fd, "gtm", 30)), metaPixel: idOnly(str(fd, "metaPixel", 30)) };
  for (const [k, v] of Object.entries(ids)) if (str(fd, k, 30) && !v) flash("/admin/integrations", `${k.toUpperCase()} id looks invalid (letters, numbers, - and _ only).`, "error");
  await saveCfg("appearance", { ...APPEARANCE_DEFAULTS, ...cur, ...ids });
  await audit(user.id, "integrations.save", "settings", "appearance");
  revalidateTag("settings"); revalidatePath("/", "layout");
  flash("/admin/integrations", "Tracking IDs saved.");
}
