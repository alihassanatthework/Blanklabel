import { Card, PageHead } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";

const KINDS: [string, string][] = [["products", "Products (CSV)"], ["orders", "Orders (CSV)"], ["customers", "Customers (CSV)"], ["posts", "Posts & pages (JSON)"], ["comments", "Comments (CSV)"], ["coupons", "Coupons (CSV)"], ["subscribers", "Subscribers (CSV)"], ["reviews", "Reviews (CSV)"], ["audit", "Activity log (CSV)"]];
export default async function ExportHub() {
  await requireStaff("tools");
  return <div><PageHead title="Export" /><Card><ul className="space-y-2 text-sm">{KINDS.map(([k, l]) => <li key={k}><a className="text-navy-700 hover:underline" href={`/admin/tools/export/${k}`}>{l}</a></li>)}</ul></Card></div>;
}
