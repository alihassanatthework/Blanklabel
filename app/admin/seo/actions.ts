"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { saveCfg } from "@/lib/server/config";
import { audit } from "@/lib/server/http";
import { bool, flash, str } from "@/lib/server/kit";

export async function saveSeo(fd: FormData) {
  const user = await requireStaff("seo");
  await saveCfg("seo", {
    titleTemplate: str(fd, "titleTemplate", 120) || "%s | BlankLabels.com", defaultDescription: str(fd, "defaultDescription", 300), ogImage: str(fd, "ogImage", 500), orgName: str(fd, "orgName", 120), orgLogo: str(fd, "orgLogo", 500),
    sameAs: str(fd, "sameAs", 1000), sitemapProducts: bool(fd, "sitemapProducts"), sitemapPosts: bool(fd, "sitemapPosts"), sitemapPages: bool(fd, "sitemapPages"), robotsExtra: str(fd, "robotsExtra", 4000), jsonLdProduct: bool(fd, "jsonLdProduct"), jsonLdOrg: bool(fd, "jsonLdOrg"),
  });
  await audit(user.id, "seo.save", "settings", "seo");
  revalidateTag("settings"); revalidatePath("/sitemap.xml"); revalidatePath("/robots.txt");
  flash("/admin/seo", "SEO settings saved.");
}
