import { ProductSearch } from "@/components/admin/ProductSearch";
import { H1, Panel, btn, field } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import type { Product } from "@/types";
import { saveProduct } from "../actions";

export default async function Products() {
  await requireStaff("products");
  const db = await getDb();
  const { rows } = await db.query<{ data: Product; status: string }>(
    "select data, status from products order by (data->>'sortRank')::numeric, id",
  );
  return (
    <div>
      <H1>Products</H1>
      <p className="text-ink-600 mb-4 text-sm">
        Edits go live on the storefront immediately. Prices are per option (e.g. &ldquo;500 Sheets&rdquo;), as
        in the old WooCommerce variations; the server prices every order from these values.
      </p>
      <ProductSearch
        items={rows.map(({ data: p, status }) => ({
          id: p.id,
          status,
          text: [
            p.sku,
            p.name,
            p.shortName,
            p.slug,
            p.categoryId,
            p.format,
            p.material,
            `${p.widthIn}x${p.lengthIn}`,
            `${p.widthIn}" x ${p.lengthIn}"`,
            ...p.printers,
            status,
          ]
            .join(" ")
            .toLowerCase(),
          node: (
            <Panel>
              <form
                action={saveProduct}
                className="grid gap-3 lg:grid-cols-[minmax(280px,1fr)_minmax(0,2fr)]"
              >
                <input type="hidden" name="id" value={p.id} />
                <div className="space-y-2">
                  <p className="text-ink-600 font-mono text-xs">{p.sku}</p>
                  <input name="name" defaultValue={p.name} className={`${field} w-full`} aria-label="Name" />
                  <textarea
                    name="description"
                    defaultValue={p.description}
                    rows={2}
                    className={`${field} h-auto w-full py-1`}
                    aria-label="Description"
                  />
                </div>
                <div className="space-y-2">
                  <select name="status" defaultValue={status} className={field}>
                    <option>published</option>
                    <option>draft</option>
                    <option>archived</option>
                  </select>
                  <div className="flex flex-wrap gap-2">
                    {/* Option prices, as in WooCommerce variations: "500 Sheets" = $62.74 */}
                    {p.tiers.map((t, i) => (
                      <label key={i} className="text-ink-600 text-xs">
                        {p.optionName}: {t.label} ($)
                        <br />
                        <input
                          name={`tier${i}`}
                          defaultValue={(Math.round(t.unitPrice * t.minQty * 100) / 100).toFixed(2)}
                          className={`${field} w-24`}
                        />
                      </label>
                    ))}
                  </div>
                  <button className={btn}>Save</button>
                </div>
              </form>
            </Panel>
          ),
        }))}
      />
    </div>
  );
}
