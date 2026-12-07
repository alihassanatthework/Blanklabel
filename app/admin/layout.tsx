import type { Metadata } from "next";
import Link from "next/link";
import { Sidebar } from "@/components/admin/Sidebar";
import { hasAddon, type Addon } from "@/lib/admin/addons";
import { ADMIN_NAV, type NavGroup } from "@/lib/admin/nav";
import { allRoles, capsOf, requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { adminSignOut } from "./actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff("dashboard"); // signed-out -> /login, no access -> 404
  const caps = new Set(await capsOf(user.role));
  const roleLabel = (await allRoles()).get(user.role)?.label ?? user.role;
  const groups: NavGroup[] = ADMIN_NAV.map((g) => (g.items ? { ...g, items: g.items.filter((i) => caps.has(i.cap)) } : g))
    .filter((g) => (g.items ? g.items.length > 0 : g.cap && caps.has(g.cap)));

  const db = await getDb();
  const badges = (
    await db.query<{ comments: number; orders: number; reviews: number; messages: number }>(
      `select (select count(*) from comments where status = 'pending')::int as comments,
              (select count(*) from orders where status in ('paid','processing'))::int as orders,
              (select count(*) from reviews where status = 'pending')::int as reviews,
              (select count(*) from contact_messages where status = 'new')::int as messages`,
    )
  ).rows[0];
  const newMenu = [
    { href: "/admin/posts/new", label: "Post", cap: "posts", addon: "blog" },
    { href: "/admin/pages/new", label: "Page", cap: "pages", addon: "pages" },
    { href: "/admin/products/new", label: "Product", cap: "products" },
    { href: "/admin/orders/new", label: "Order", cap: "orders" },
    { href: "/admin/coupons/new", label: "Coupon", cap: "promos", addon: "marketing" },
    { href: "/admin/users/new", label: "User", cap: "users" },
  ].filter((n) => caps.has(n.cap) && hasAddon(n.addon as Addon | undefined));

  return (
    <div className="container-x py-6">
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-white px-4 py-3 text-sm shadow-sm">
        <span className="mr-1 border-r border-line pr-4 text-base font-bold text-logo-blue">Store admin</span>
        <Link href="/" className="font-semibold text-navy-900 hover:underline" target="_blank">
          View site
        </Link>
        {newMenu.length > 0 && (
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-[8px] bg-logo-blue px-3 py-1 font-semibold text-white">+ New</summary>
            <ul className="absolute z-30 mt-1 w-40 rounded-[10px] border border-line bg-white p-1 shadow-lg">
              {newMenu.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="block rounded px-3 py-1.5 hover:bg-navy-50">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        {badges.orders > 0 && caps.has("orders") && (
          <Link href="/admin/orders?status=processing" className="rounded-full bg-navy-50 px-2.5 py-1 font-semibold text-navy-900">
            {badges.orders} to ship
          </Link>
        )}
        {hasAddon("comments") && badges.comments > 0 && caps.has("comments") && (
          <Link href="/admin/comments?status=pending" className="rounded-full bg-navy-50 px-2.5 py-1 font-semibold text-navy-900">
            {badges.comments} comments pending
          </Link>
        )}
        <details className="relative ml-auto">
          <summary className="cursor-pointer list-none font-semibold text-navy-900">
            {user.displayName} <span className="font-normal text-ink-600">({roleLabel})</span>
          </summary>
          <div className="absolute right-0 z-30 mt-1 w-56 rounded-[10px] border border-line bg-white p-1 shadow-lg">
            <Link href="/admin/profile" className="block rounded px-3 py-1.5 hover:bg-navy-50">
              Edit my profile
            </Link>
            <form action={adminSignOut}>
              <button className="block w-full rounded px-3 py-1.5 text-left hover:bg-navy-50">Sign out</button>
            </form>
          </div>
        </details>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <Sidebar groups={groups} badges={badges} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
