import { H1, Panel, Table, btn, btnGhost, cents, field } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { savePromo, togglePromo } from "../actions";

export default async function Promos() {
  await requireStaff("promos");
  const db = await getDb();
  const { rows } = await db.query<{ code: string; type: string; value: number; min_spend_cents: number; usage_limit: number | null; used: number; ends_at: Date | null; active: boolean }>(
    "select * from promo_codes order by code",
  );
  return (
    <div>
      <H1>Promotions</H1>
      <Table head={["Code", "Type", "Value", "Min spend", "Used", "Expires", "Active", ""]}>
        {rows.map((p) => (
          <tr key={p.code}>
            <td className="font-semibold">{p.code}</td>
            <td>{p.type}</td>
            <td>{p.type === "percent" ? `${p.value}%` : p.type === "fixed" ? cents(p.value) : "Free shipping"}</td>
            <td>{cents(p.min_spend_cents)}</td>
            <td>
              {p.used}
              {p.usage_limit ? ` / ${p.usage_limit}` : ""}
            </td>
            <td>{p.ends_at ? new Date(p.ends_at).toLocaleDateString() : "-"}</td>
            <td>{p.active ? "Yes" : "No"}</td>
            <td>
              <form action={togglePromo}>
                <input type="hidden" name="code" value={p.code} />
                <button className={btnGhost}>{p.active ? "Disable" : "Enable"}</button>
              </form>
            </td>
          </tr>
        ))}
      </Table>
      <Panel title="Create or update a code" className="mt-6">
        <form action={savePromo} className="flex flex-wrap items-end gap-2">
          <input name="code" placeholder="CODE" required className={field} />
          <select name="type" className={field}>
            <option value="percent">Percent off</option>
            <option value="fixed">Fixed $ off</option>
            <option value="free_shipping">Free shipping</option>
          </select>
          <input name="value" type="number" step="0.01" placeholder="Value (% or $)" defaultValue={0} className={`${field} w-32`} />
          <input name="min" type="number" step="0.01" placeholder="Min spend $" defaultValue={0} className={`${field} w-28`} />
          <input name="limit" type="number" placeholder="Usage limit" className={`${field} w-28`} />
          <input name="ends" type="date" className={field} />
          <button className={btn}>Save code</button>
        </form>
      </Panel>
    </div>
  );
}
