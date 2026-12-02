import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { fail, parseBody, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Line = { productId: string; qty: number };
const lines = z.array(z.object({ productId: z.string().min(1).max(64), qty: z.number().int().min(1).max(10_000) })).max(100);

/** GET /api/cart - the signed-in customer's saved cart (cross-device). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ lines: [], promo: null });
  const db = await getDb();
  const { rows } = await db.query<{ lines: Line[]; promo: string | null }>("select lines, promo from carts where user_id = $1", [user.id]);
  return NextResponse.json(rows[0] ?? { lines: [], promo: null });
}

/**
 * POST /api/cart - merge the device's local cart into the saved cart (used at sign-in; quantities take the larger value),
 * PUT /api/cart - replace the saved cart (used on every change while signed in).
 * Prices are never stored: they are recalculated on the server at quote and checkout time.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Not signed in");
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const p = await parseBody(req, z.object({ lines, promo: z.string().max(40).nullish() }));
  if ("res" in p) return p.res;
  const db = await getDb();
  const { rows } = await db.query<{ lines: Line[]; promo: string | null }>("select lines, promo from carts where user_id = $1", [user.id]);
  const merged = new Map<string, number>((rows[0]?.lines ?? []).map((l) => [l.productId, l.qty]));
  for (const l of p.data.lines) merged.set(l.productId, Math.max(merged.get(l.productId) ?? 0, l.qty));
  const out = [...merged].map(([productId, qty]) => ({ productId, qty }));
  const promo = p.data.promo ?? rows[0]?.promo ?? null;
  await db.query(
    `insert into carts(user_id, lines, promo) values($1,$2::jsonb,$3)
     on conflict (user_id) do update set lines = excluded.lines, promo = excluded.promo, updated_at = now()`,
    [user.id, JSON.stringify(out), promo],
  );
  return NextResponse.json({ lines: out, promo });
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Not signed in");
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const p = await parseBody(req, z.object({ lines, promo: z.string().max(40).nullish() }));
  if ("res" in p) return p.res;
  const db = await getDb();
  await db.query(
    `insert into carts(user_id, lines, promo) values($1,$2::jsonb,$3)
     on conflict (user_id) do update set lines = excluded.lines, promo = excluded.promo, updated_at = now()`,
    [user.id, JSON.stringify(p.data.lines), p.data.promo ?? null],
  );
  return NextResponse.json({ ok: true });
}
