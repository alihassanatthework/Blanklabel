import type { QuoteInput, SampleInput } from "@/lib/schemas";
import { randomRef } from "@/lib/utils";

async function send(slug: string, body: unknown): Promise<{ reference?: string }> {
  const res = await fetch(`/api/forms/submit/${slug}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as { error?: string; reference?: string };
  if (!res.ok) throw new Error(data.error ?? "We couldn't send that. Please try again.");
  return data;
}

/* ---------- Still-simulated actions (P1 scope: quotes, samples, newsletter). Contact, checkout and accounts are real. ---------- */

function remember(key: string, value: unknown) {
  try {
    const prev = JSON.parse(localStorage.getItem(key) ?? "[]");
    localStorage.setItem(key, JSON.stringify([...prev, value]));
  } catch {
    /* storage unavailable - demo still succeeds */
  }
}

export async function submitQuote(input: QuoteInput): Promise<{ reference: string }> {
  const r = await send("quote", input).catch(() => null);
  const reference = r?.reference ?? randomRef("QTE", 6);
  remember("demo_quotes", { reference, ...input, at: new Date().toISOString() });
  return { reference };
}

export async function submitSample(input: SampleInput): Promise<{ reference: string }> {
  const r = await send("sample", input).catch(() => null);
  const reference = r?.reference ?? randomRef("SMP", 5);
  remember("demo_samples", { reference, ...input, at: new Date().toISOString() });
  return { reference };
}

export async function subscribeNewsletter(email: string): Promise<{ code: "WELCOME10" }> {
  await send("newsletter", { email }).catch(() => null);
  remember("demo_newsletter", { email, at: new Date().toISOString() });
  return { code: "WELCOME10" };
}
