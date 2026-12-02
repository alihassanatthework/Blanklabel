import "server-only";
import { getDb, type Queryable } from "./db";

/** One source of truth for every customer-facing promise (plan F-30). Editable in /admin/settings. */
export interface PolicySettings {
  returnsDays: number;
  restockingFeePct: number; // 0 = no fee
  dispatchCutoff: string; // e.g. "2 pm ET"
  groundDays: string; // e.g. "2-5"
  expeditedDays: string;
  returnLabelPrepaid: boolean;
}
export interface ShippingSettings {
  groundCents: number; // charged when subtotal is below the free threshold
  freeGroundMinCents: number; // 0 = ground is always free
  expeditedCents: number;
  remoteStates: string[]; // surcharge zones (AK, HI, territories, APO/FPO)
  remoteSurchargeCents: number;
}
export interface TaxSettings {
  /** Combined state+local rate by 2-letter state code. States not listed are charged 0. */
  rates: Record<string, number>;
  shippingTaxable: boolean;
}
export interface InventorySettings {
  reservationMinutes: number;
}

export interface AppSettings {
  policy: PolicySettings;
  shipping: ShippingSettings;
  tax: TaxSettings;
  inventory: InventorySettings;
}

// ASSUMPTIONS pending client sign-off (plan section 9.1): values mirror the demo, not the live site.
export const DEFAULT_SETTINGS: AppSettings = {
  policy: {
    returnsDays: 60,
    restockingFeePct: 0,
    dispatchCutoff: "2 pm ET",
    groundDays: "2-5",
    expeditedDays: "1-2",
    returnLabelPrepaid: true,
  },
  shipping: {
    groundCents: 0,
    freeGroundMinCents: 0,
    expeditedCents: 1495,
    remoteStates: ["AK", "HI", "PR", "GU", "VI", "AA", "AE", "AP"],
    remoteSurchargeCents: 1500,
  },
  // NC (seller's home state) only until the accountant confirms nexus states. NOT tax advice.
  tax: { rates: { NC: 0.0725 }, shippingTaxable: false },
  inventory: { reservationMinutes: 30 },
};

export async function getSettings(q?: Queryable): Promise<AppSettings> {
  const db = q ?? (await getDb());
  const { rows } = await db.query<{ key: keyof AppSettings; value: unknown }>("select key, value from settings");
  const out: AppSettings = structuredClone(DEFAULT_SETTINGS);
  for (const r of rows) {
    if (r.key in out) (out as unknown as Record<string, unknown>)[r.key] = { ...(out[r.key] as object), ...(r.value as object) };
  }
  return out;
}

export async function saveSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  const db = await getDb();
  await db.query(
    `insert into settings(key, value) values($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}
