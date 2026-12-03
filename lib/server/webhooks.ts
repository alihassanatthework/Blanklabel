import "server-only";
import { createHmac } from "node:crypto";
import { getDb } from "./db";

export const TOPICS = ["order.created", "order.paid", "order.updated", "order.refunded", "product.updated", "form.submitted", "*"];

async function deliver(h: { id: number; url: string; secret: string }, topic: string, payload: unknown, deliveryId?: number): Promise<boolean> {
  const db = await getDb();
  const body = JSON.stringify({ topic, at: new Date().toISOString(), data: payload });
  const sig = createHmac("sha256", h.secret).update(body).digest("base64");
  let code: number | null = null, text = "", ok = false;
  try {
    const res = await fetch(h.url, { method: "POST", headers: { "Content-Type": "application/json", "X-BL-Topic": topic, "X-BL-Signature": sig, "User-Agent": "BlankLabels-Webhook/1" }, body, signal: AbortSignal.timeout(6000) });
    code = res.status; text = (await res.text()).slice(0, 300); ok = res.ok;
  } catch (e) { text = e instanceof Error ? e.message : "request failed"; }
  if (deliveryId) await db.query("update webhook_deliveries set status_code=$2, response=$3, ok=$4, attempts = attempts + 1 where id = $1", [deliveryId, code, text, ok]);
  else await db.query("insert into webhook_deliveries(webhook_id, topic, payload, status_code, response, ok) values($1,$2,$3::jsonb,$4,$5,$6)", [h.id, topic, JSON.stringify(payload), code, text, ok]);
  return ok;
}

/** Fire-and-forget (awaited with a short timeout) delivery to every active webhook subscribed to the topic. Never throws. */
export async function dispatch(topic: string, payload: unknown): Promise<void> {
  try {
    const db = await getDb();
    const hooks = (await db.query<{ id: number; url: string; secret: string }>("select id, url, secret from webhooks where status = 'active' and (topic = $1 or topic = '*')", [topic])).rows;
    await Promise.all(hooks.map((h) => deliver(h, topic, payload)));
  } catch { /* webhooks must never break the action that triggered them */ }
}
export async function redeliver(deliveryId: number): Promise<boolean> {
  const db = await getDb();
  const d = (await db.query<{ id: number; topic: string; payload: unknown; webhook_id: number }>("select id, topic, payload, webhook_id from webhook_deliveries where id = $1", [deliveryId])).rows[0];
  const h = d && (await db.query<{ id: number; url: string; secret: string }>("select id, url, secret from webhooks where id = $1", [d.webhook_id])).rows[0];
  return d && h ? deliver(h, d.topic, d.payload, d.id) : false;
}
export async function retryDeliveries(): Promise<number> {
  const db = await getDb();
  const rows = (await db.query<{ id: number }>("select id from webhook_deliveries where not ok and attempts < 4 and created_at > now() - interval '2 days' order by id limit 20")).rows;
  let n = 0;
  for (const r of rows) if (await redeliver(r.id)) n++;
  return n;
}
