import { NextResponse } from "next/server";
import { mockAllowed, stripeEnabled } from "@/lib/server/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Which payment provider the checkout should use. The publishable key is public by design; the secret key never leaves the server. */
export async function GET() {
  const key = process.env.STRIPE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null;
  if (stripeEnabled() && key) return NextResponse.json({ provider: "stripe", publishableKey: key });
  if (mockAllowed()) return NextResponse.json({ provider: "mock", publishableKey: null });
  return NextResponse.json({ provider: "unavailable", publishableKey: null });
}
