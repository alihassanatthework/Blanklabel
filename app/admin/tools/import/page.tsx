import Link from "next/link";
import { Card, PageHead } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";

export default async function ImportHub() {
  await requireStaff("tools");
  return (
    <div><PageHead title="Import" />
      <div className="grid max-w-3xl gap-4">
        <Card title="Products (CSV)"><p className="text-sm text-ink-600">WooCommerce-style CSV with column mapping, preview and update-existing option.</p><Link className="mt-2 inline-block text-sm text-navy-700 hover:underline" href="/admin/products/import">Open product importer →</Link></Card>
        <Card title="Redirects (CSV)"><p className="text-sm text-ink-600">Old URL, new URL, status code.</p><Link className="mt-2 inline-block text-sm text-navy-700 hover:underline" href="/admin/redirects">Open redirects →</Link></Card>
        <Card title="Newsletter subscribers"><p className="text-sm text-ink-600">Paste a list of emails.</p><Link className="mt-2 inline-block text-sm text-navy-700 hover:underline" href="/admin/subscribers">Open subscribers →</Link></Card>
        <Card title="WordPress content (WXR)"><p className="text-sm text-ink-600">Not available: this site was rebuilt rather than migrated from a WordPress install, so no WXR import is needed. Use Export for backups.</p></Card>
      </div></div>
  );
}
