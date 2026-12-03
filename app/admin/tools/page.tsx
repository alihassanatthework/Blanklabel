import Link from "next/link";
import { Card, PageHead } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";

const ITEMS: [string, string, string][] = [
  ["/admin/tools/import", "Import", "Products, redirects and subscribers from CSV."], ["/admin/tools/export", "Export", "Download products, orders, customers, posts, comments and more."],
  ["/admin/tools/health", "Site health", "Configuration checks and recommendations."], ["/admin/tools/privacy", "Privacy requests", "Export or erase a person's data."],
  ["/admin/tools/logs", "Logs", "Application errors and warnings."], ["/admin/tools/scheduled", "Scheduled actions", "Background jobs: run, cancel, retry."],
  ["/admin/tools/maintenance", "Maintenance", "Cache purge, cleanup and maintenance mode."], ["/admin/tools/api-keys", "REST API keys", "Read/write keys for /api/v1."],
  ["/admin/tools/webhooks", "Webhooks", "Signed event deliveries to other systems."], ["/admin/backups", "Backups", "Download data snapshots."], ["/admin/trash", "Trash", "Restore or permanently delete removed items."],
];
export default async function Tools() {
  await requireStaff("tools");
  return <div><PageHead title="Tools" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ITEMS.map(([h, t, d]) => <Link key={h} href={h}><Card className="h-full hover:border-navy-700"><h2 className="text-h4">{t}</h2><p className="mt-1 text-sm text-ink-600">{d}</p></Card></Link>)}</div></div>;
}
