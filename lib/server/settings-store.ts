import "server-only";
import { GROUPS, EXTRA_DEFAULTS, type SField, type SGroup } from "@/lib/admin/settings-schema";
import { DISCUSSION_DEFAULTS, GENERAL_DEFAULTS, MEDIA_DEFAULTS, PERMALINK_DEFAULTS, READING_DEFAULTS } from "./config";
import { getDb } from "./db";
import { DEFAULT_SETTINGS } from "./settings";

const DEFAULTS: Record<string, Record<string, unknown>> = {
  general: GENERAL_DEFAULTS as unknown as Record<string, unknown>, reading: READING_DEFAULTS as unknown as Record<string, unknown>, discussion: DISCUSSION_DEFAULTS as unknown as Record<string, unknown>,
  media: MEDIA_DEFAULTS as unknown as Record<string, unknown>, permalink: PERMALINK_DEFAULTS as unknown as Record<string, unknown>,
  privacy: { policyPageId: null }, writing: { defaultPostCategory: null, defaultFormat: "standard" },
  policy: DEFAULT_SETTINGS.policy as unknown as Record<string, unknown>, shipping: DEFAULT_SETTINGS.shipping as unknown as Record<string, unknown>,
  tax: DEFAULT_SETTINGS.tax as unknown as Record<string, unknown>, inventory: DEFAULT_SETTINGS.inventory as unknown as Record<string, unknown>,
  ...EXTRA_DEFAULTS,
};

export const findGroup = (slug: string): SGroup | undefined => GROUPS.find((g) => g.slug === slug);
export const groupFields = (g: SGroup): SField[] => g.sections.flatMap((s) => s.fields);

/** Current value of every key used by a group, merged over defaults. */
export async function loadKeys(keys: string[]): Promise<Record<string, Record<string, unknown>>> {
  const db = await getDb();
  const { rows } = await db.query<{ key: string; value: Record<string, unknown> }>("select key, value from settings where key = any($1::text[])", [keys]);
  const out: Record<string, Record<string, unknown>> = {};
  for (const k of keys) out[k] = { ...(DEFAULTS[k] ?? {}), ...(rows.find((r) => r.key === k)?.value ?? {}) };
  return out;
}
export const keysOf = (g: SGroup) => [...new Set(groupFields(g).map((f) => f.name.split(".")[0]))];
export const getVal = (all: Record<string, Record<string, unknown>>, name: string) => { const [k, p] = name.split("."); return all[k]?.[p]; };

/** Parse one submitted field into its stored value (or an error). */
export function parseField(f: SField, fd: FormData): { value: unknown } | { error: string } {
  const raw = String(fd.get(f.name) ?? "");
  switch (f.type) {
    case "bool": return { value: fd.get(f.name) === "on" };
    case "number": {
      if (raw.trim() === "") return { value: f.name.endsWith("Id") || f.name.endsWith("Category") ? null : (f.min ?? 0) };
      const n = Number(raw);
      if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) return { error: `${f.label}: enter a number${f.min !== undefined ? ` from ${f.min}` : ""}${f.max !== undefined ? ` to ${f.max}` : ""}.` };
      return { value: n };
    }
    case "money": { const n = Number(raw.replace(/[$,\s]/g, "") || "0"); return Number.isFinite(n) && n >= 0 && n < 1e7 ? { value: Math.round(n * 100) } : { error: `${f.label}: enter a dollar amount.` }; }
    case "select": return f.options?.some((o) => o.value === raw) ? { value: /^\d+$/.test(raw) && f.name.endsWith("weekStartsOn") ? Number(raw) : raw } : { error: `${f.label}: choose one of the options.` };
    case "list": return { value: raw.split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 200) };
    case "rates": {
      const rates: Record<string, number> = {};
      for (const line of raw.split(/\r?\n/)) {
        const m = line.trim().match(/^([A-Za-z]{2})\s*[=,:]\s*([\d.]+)%?$/);
        if (!line.trim()) continue;
        if (!m) return { error: `Tax rates: "${line.trim().slice(0, 30)}" is not STATE=percent.` };
        const r = Number(m[2]) / 100;
        if (!(r >= 0 && r < 0.2)) return { error: `Tax rates: ${m[1]} must be between 0% and 20%.` };
        rates[m[1].toUpperCase()] = Math.round(r * 1e6) / 1e6;
      }
      return { value: rates };
    }
    case "email": return raw === "" || /^\S+@\S+\.\S+$/.test(raw) ? { value: raw.trim() } : { error: `${f.label}: enter a valid email.` };
    case "url": return raw === "" || /^https?:\/\/\S+$/.test(raw) ? { value: raw.trim().replace(/\/+$/, "") } : { error: `${f.label}: enter a full URL starting with https://` };
    default: return { value: raw.trim().slice(0, 5000) };
  }
}

export async function saveGroup(g: SGroup, fd: FormData): Promise<string | null> {
  const all = await loadKeys(keysOf(g));
  const errors: string[] = [];
  for (const f of groupFields(g)) {
    const r = parseField(f, fd);
    if ("error" in r) { errors.push(r.error); continue; }
    const [k, p] = f.name.split(".");
    all[k][p] = r.value;
  }
  if (errors.length) return errors[0];
  const db = await getDb();
  for (const [k, v] of Object.entries(all)) await db.query(`insert into settings(key, value) values($1,$2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()`, [k, JSON.stringify(v)]);
  return null;
}
