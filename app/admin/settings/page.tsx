import { H1, Panel, btn, field } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/settings";
import { saveSettings } from "../actions";

function L({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-ink-600">{t}</span>
      {children}
    </label>
  );
}

export default async function Settings() {
  await requireStaff("settings");
  const s = await getSettings();
  return (
    <div>
      <H1>Policies, shipping &amp; tax</H1>
      <p className="mb-4 max-w-3xl text-sm text-ink-600">
        One source of truth: the storefront banners, product pages, shipping and returns policy pages, cart and checkout all read these values, so they can never disagree.
        Confirm every value with the business owner (and tax rates with your accountant) before launch.
      </p>
      <form action={saveSettings} className="grid gap-5 lg:grid-cols-3">
        <Panel title="Returns & dispatch">
          <div className="space-y-3">
            <L t="Return window (days)">
              <input name="returnsDays" type="number" defaultValue={s.policy.returnsDays} className={`${field} w-full`} />
            </L>
            <L t="Restocking fee (%) - 0 for none">
              <input name="restockingFeePct" type="number" step="0.5" defaultValue={s.policy.restockingFeePct} className={`${field} w-full`} />
            </L>
            <L t="Same-day dispatch cut-off">
              <input name="dispatchCutoff" defaultValue={s.policy.dispatchCutoff} className={`${field} w-full`} />
            </L>
            <L t="Ground delivery (business days)">
              <input name="groundDays" defaultValue={s.policy.groundDays} className={`${field} w-full`} />
            </L>
            <L t="Expedited delivery (business days)">
              <input name="expeditedDays" defaultValue={s.policy.expeditedDays} className={`${field} w-full`} />
            </L>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="returnLabelPrepaid" defaultChecked={s.policy.returnLabelPrepaid} /> We provide a prepaid return label
            </label>
          </div>
        </Panel>
        <Panel title="Shipping ($)">
          <div className="space-y-3">
            <L t="Ground price when below the free threshold">
              <input name="ground" type="number" step="0.01" defaultValue={s.shipping.groundCents / 100} className={`${field} w-full`} />
            </L>
            <L t="Free ground shipping from subtotal (0 = always free)">
              <input name="freeMin" type="number" step="0.01" defaultValue={s.shipping.freeGroundMinCents / 100} className={`${field} w-full`} />
            </L>
            <L t="Expedited price">
              <input name="expedited" type="number" step="0.01" defaultValue={s.shipping.expeditedCents / 100} className={`${field} w-full`} />
            </L>
            <L t={`Surcharge for ${s.shipping.remoteStates.join(", ")}`}>
              <input name="remote" type="number" step="0.01" defaultValue={s.shipping.remoteSurchargeCents / 100} className={`${field} w-full`} />
            </L>
          </div>
        </Panel>
        <Panel title="Sales tax">
          <div className="space-y-3">
            <L t="Rates by state, e.g. NC=7.25 SC=6 (percent). Unlisted states = 0%">
              <textarea
                name="taxRates"
                rows={4}
                defaultValue={Object.entries(s.tax.rates)
                  .map(([k, v]) => `${k}=${+(v * 100).toFixed(4)}`)
                  .join(" ")}
                className={`${field} h-auto w-full py-1`}
              />
            </L>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="shippingTaxable" defaultChecked={s.tax.shippingTaxable} /> Shipping is taxable
            </label>
            <p className="text-xs text-ink-600">This is a rate table, not a tax engine. For multi-state compliance connect Stripe Tax or AvaTax.</p>
          </div>
        </Panel>
        <div className="lg:col-span-3">
          <button className={btn}>Save settings</button>
        </div>
      </form>
    </div>
  );
}
