import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/http";
import { getOrdersForUser } from "@/lib/server/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/account - the signed-in customer's profile and their OWN orders (ownership enforced by user_id). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Sign in to view your account");
  const orders = await getOrdersForUser(user.id);
  return NextResponse.json(
    {
      user,
      orders: orders.map((o) => ({
        orderNumber: o.number, date: o.createdAt, status: o.status, totalCents: o.totalCents, tracking: o.tracking,
        lines: o.lines.map((l) => ({ productId: l.productId, qty: l.qty, option: l.option })),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
