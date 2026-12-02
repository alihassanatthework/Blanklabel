import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, type Queryable } from "./db";

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";

export const fail = (status: number, error: string, extra?: Record<string, unknown>) => NextResponse.json({ error, ...extra }, { status });

/** CSRF defence for cookie-authenticated mutations: the Origin header, when sent, must match our host. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Fixed-window rate limit stored in Postgres, so it holds across serverless instances. Returns true when allowed. */
export async function rateLimit(key: string, max: number, windowSec: number, q?: Queryable): Promise<boolean> {
  const db = q ?? (await getDb());
  const { rows } = await db.query<{ count: number }>(
    `insert into rate_limits(key, count, reset_at) values($1, 1, now() + ($2 || ' seconds')::interval)
     on conflict (key) do update set
       count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at < now() then now() + ($2 || ' seconds')::interval else rate_limits.reset_at end
     returning count`,
    [key, String(windowSec)],
  );
  return rows[0].count <= max;
}

/** Parse a JSON body with zod. Returns the data or a ready-made 400 response. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<{ data: z.infer<S> } | { res: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { res: fail(400, "Invalid JSON body") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[i.path.join(".") || "_"] ??= i.message;
    return { res: fail(422, "Please check the highlighted fields", { fields }) };
  }
  return { data: parsed.data };
}

export async function audit(userId: string | null, action: string, entity: string, entityId: string | null, before?: unknown, after?: unknown, ip?: string) {
  const db = await getDb();
  await db.query(`insert into audit_logs(user_id, action, entity, entity_id, before, after, ip) values($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)`, [
    userId,
    action,
    entity,
    entityId,
    before === undefined ? null : JSON.stringify(before),
    after === undefined ? null : JSON.stringify(after),
    ip ?? null,
  ]);
}
