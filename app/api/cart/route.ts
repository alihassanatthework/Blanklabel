import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { cartLineSchema } from "@/lib/server/commerce";
import { fail, parseBody, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Line = { productId: string; qty: number; option?: number };
const lines = z.array(cartLineSchema).max(100);
const key = (l: Line) => `${l.productId}:${l.option ?? ""}`;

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
  // Same product + option: keep the larger quantity.
  const merged = new Map<string, Line>((rows[0]?.lines ?? []).map((l) => [key(l), l]));
  for (const l of p.data.lines) {
    const prev = merged.get(key(l));
    merged.set(key(l), { ...l, qty: Math.max(prev?.qty ?? 0, l.qty) });
  }
  const out = [...merged.values()];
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
