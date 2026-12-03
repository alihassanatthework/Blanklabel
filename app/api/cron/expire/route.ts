import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { runDueJobs } from "@/lib/server/jobs";
import { expireStaleOrders } from "@/lib/server/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Scheduled job (vercel.json cron): release abandoned reservations, purge expired sessions/rate limits/tokens. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const expired = await expireStaleOrders();
  const db = await getDb();
  await db.query("delete from sessions where expires_at < now()");
  await db.query("delete from rate_limits where reset_at < now()");
  await db.query("delete from user_tokens where expires_at < now() - interval '7 days'");
  const jobs = await runDueJobs();
  return NextResponse.json({ expiredOrders: expired, jobs });
}
