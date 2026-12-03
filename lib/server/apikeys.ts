import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "./db";
import { clientIp, rateLimit } from "./http";

const hash = (k: string) => createHash("sha256").update(k).digest("hex");
export async function createApiKey(userId: string, description: string, permission: "read" | "write" | "read_write") {
  const key = `blk_${randomBytes(24).toString("base64url")}`;
  await (await getDb()).query("insert into api_keys(user_id, description, key_prefix, key_hash, permission) values($1,$2,$3,$4,$5)", [userId, description.slice(0, 120), key.slice(0, 10), hash(key), permission]);
  return key;
}
/** Authenticate `Authorization: Bearer blk_...`. Returns an error response when the key is missing, invalid, revoked or lacks the permission. */
export async function apiAuth(req: Request, need: "read" | "write"): Promise<{ res: NextResponse } | { ok: true }> {
  const deny = (status: number, error: string) => ({ res: NextResponse.json({ error }, { status }) });
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer (blk_[\w-]+)$/);
  if (!m) return deny(401, "Missing or malformed API key. Send Authorization: Bearer <key>.");
  if (!(await rateLimit(`api:${clientIp(req)}`, 120, 60))) return deny(429, "Rate limit exceeded");
  const db = await getDb();
  const k = (await db.query<{ id: number; permission: string }>("select id, permission from api_keys where key_hash = $1 and not revoked", [hash(m[1])])).rows[0];
  if (!k) return deny(401, "Invalid API key");
  if (need === "write" && k.permission === "read") return deny(403, "This key is read-only");
  if (need === "read" && k.permission === "write") return deny(403, "This key is write-only");
  await db.query("update api_keys set last_access = now() where id = $1", [k.id]);
  return { ok: true };
}
