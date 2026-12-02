import type { QuoteInput, SampleInput } from "@/lib/schemas";
import { randomRef, sleep } from "@/lib/utils";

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
  await sleep(900);
  const reference = randomRef("QTE", 6);
  remember("demo_quotes", { reference, ...input, at: new Date().toISOString() });
  return { reference };
}

export async function submitSample(input: SampleInput): Promise<{ reference: string }> {
  await sleep(800);
  const reference = randomRef("SMP", 5);
  remember("demo_samples", { reference, ...input, at: new Date().toISOString() });
  return { reference };
}

export async function subscribeNewsletter(email: string): Promise<{ code: "WELCOME10" }> {
  await sleep(600);
  remember("demo_newsletter", { email, at: new Date().toISOString() });
  return { code: "WELCOME10" };
}
