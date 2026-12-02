import type { Metadata } from "next";
import Link from "next/link";
import { canAccess, requireStaff, type Area } from "@/lib/server/auth";
import { adminSignOut } from "./actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const NAV: { href: string; label: string; area: Area }[] = [
  { href: "/admin", label: "Dashboard", area: "dashboard" },
  { href: "/admin/orders", label: "Orders", area: "orders" },
  { href: "/admin/inventory", label: "Inventory", area: "inventory" },
  { href: "/admin/products", label: "Products", area: "products" },
  { href: "/admin/promos", label: "Promotions", area: "promos" },
  { href: "/admin/messages", label: "Messages", area: "messages" },
  { href: "/admin/redirects", label: "Redirects", area: "content" },
  { href: "/admin/settings", label: "Settings", area: "settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff("dashboard"); // signed-out -> /login, customers -> Forbidden
  return (
    <div className="container-x py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <nav aria-label="Admin" className="flex flex-wrap gap-1">
          {NAV.filter((n) => canAccess(user.role, n.area)).map((n) => (
            <Link key={n.href} href={n.href} className="rounded-[8px] px-3 py-1.5 text-sm font-semibold text-navy-900 hover:bg-navy-50">
              {n.label}
            </Link>
          ))}
        </nav>
        <form action={adminSignOut} className="flex items-center gap-3 text-sm text-ink-600">
          {user.email} ({user.role})
          <button className="font-semibold text-navy-700 hover:underline">Sign out</button>
        </form>
      </div>
      <div className="pt-6">{children}</div>
    </div>
  );
}
