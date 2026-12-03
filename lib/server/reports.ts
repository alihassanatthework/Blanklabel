import "server-only";
import { getDb } from "./db";

export interface ReportCol { label: string; money?: boolean }
export interface Report {
  title: string; cols: ReportCol[]; rows: (string | number)[][]; summary: { label: string; value: number; money?: boolean; prev?: number }[];
  chart?: { labels: string[]; values: number[]; label: string; money?: boolean }; note?: string;
}
export const REPORT_TYPES: Record<string, string> = { revenue: "Revenue", orders: "Orders", products: "Products", categories: "Categories", coupons: "Coupons", taxes: "Taxes", stock: "Stock", customers: "Customers", downloads: "Downloads" };
const PAID = "o.payment_status in ('paid','partially_refunded','refunded') and o.trashed_at is null";
const AT = "coalesce(o.paid_at, o.created_at)";

export async function totals(from: Date, to: Date) {
  const db = await getDb();
  return (await db.query<{ orders: number; gross: number; refunds: number; net: number; tax: number; shipping: number; discount: number }>(
    `select count(*)::int orders, coalesce(sum(subtotal_cents),0)::int gross, coalesce(sum(refunded_cents),0)::int refunds, coalesce(sum(total_cents - refunded_cents),0)::int net,
            coalesce(sum(tax_cents),0)::int tax, coalesce(sum(shipping_cents),0)::int shipping, coalesce(sum(discount_cents),0)::int discount
       from orders o where ${PAID} and ${AT} >= $1 and ${AT} < $2`, [from, to])).rows[0];
}

export async function buildReport(type: string, from: Date, to: Date, group: "day" | "week" | "month", compare: boolean): Promise<Report | null> {
  if (!REPORT_TYPES[type]) return null;
  const db = await getDb();
  const len = to.getTime() - from.getTime();
  const prev = compare ? await totals(new Date(from.getTime() - len), from) : null;
  const cur = await totals(from, to);
  const p = [from, to];
  const q = async <T,>(sql: string, params: unknown[] = p) => (await db.query<T>(sql, params)).rows;
  switch (type) {
    case "revenue": {
      const rows = await q<{ d: string; orders: number; gross: number; discount: number; shipping: number; tax: number; refunds: number; net: number }>(
        `select to_char(date_trunc('${group}', ${AT}), 'YYYY-MM-DD') d, count(*)::int orders, sum(subtotal_cents)::int gross, sum(discount_cents)::int discount, sum(shipping_cents)::int shipping, sum(tax_cents)::int tax, sum(refunded_cents)::int refunds, sum(total_cents - refunded_cents)::int net
           from orders o where ${PAID} and ${AT} >= $1 and ${AT} < $2 group by 1 order by 1`);
      return { title: "Revenue", cols: [{ label: group === "day" ? "Date" : group === "week" ? "Week of" : "Month" }, { label: "Orders" }, { label: "Gross sales", money: true }, { label: "Discounts", money: true }, { label: "Shipping", money: true }, { label: "Tax", money: true }, { label: "Refunds", money: true }, { label: "Net", money: true }],
        rows: rows.map((r) => [r.d, r.orders, r.gross, r.discount, r.shipping, r.tax, r.refunds, r.net]),
        summary: [{ label: "Net revenue", value: cur.net, money: true, prev: prev?.net }, { label: "Orders", value: cur.orders, prev: prev?.orders }, { label: "Gross sales", value: cur.gross, money: true, prev: prev?.gross }, { label: "Refunds", value: cur.refunds, money: true, prev: prev?.refunds }, { label: "Avg order", value: cur.orders ? Math.round(cur.net / cur.orders) : 0, money: true, prev: prev && prev.orders ? Math.round(prev.net / prev.orders) : prev ? 0 : undefined }],
        chart: { labels: rows.map((r) => r.d), values: rows.map((r) => r.net), label: "Net revenue", money: true } };
    }
    case "orders": {
      const byDay = await q<{ d: string; n: number }>(`select to_char(date_trunc('${group}', o.created_at), 'YYYY-MM-DD') d, count(*)::int n from orders o where o.trashed_at is null and o.created_at >= $1 and o.created_at < $2 group by 1 order by 1`);
      const rows = await q<{ status: string; n: number; total: number }>("select status, count(*)::int n, coalesce(sum(total_cents),0)::int total from orders o where o.trashed_at is null and o.created_at >= $1 and o.created_at < $2 group by 1 order by 2 desc");
      return { title: "Orders by status", cols: [{ label: "Status" }, { label: "Orders" }, { label: "Value", money: true }], rows: rows.map((r) => [r.status.replace(/_/g, " "), r.n, r.total]),
        summary: [{ label: "Paid orders", value: cur.orders, prev: prev?.orders }, { label: "All orders", value: rows.reduce((s, r) => s + r.n, 0) }], chart: { labels: byDay.map((r) => r.d), values: byDay.map((r) => r.n), label: "Orders placed" } };
    }
    case "products": {
      const rows = await q<{ sku: string; name: string; qty: number; orders: number; rev: number }>(
        `select l->>'sku' sku, max(l->>'name') name, sum((l->>'qty')::int)::int qty, count(distinct o.id)::int orders, sum((l->>'lineCents')::int)::int rev from orders o, jsonb_array_elements(o.lines) l where ${PAID} and ${AT} >= $1 and ${AT} < $2 group by 1 order by rev desc limit 200`);
      return { title: "Top products", cols: [{ label: "SKU" }, { label: "Product" }, { label: "Units sold" }, { label: "Orders" }, { label: "Revenue", money: true }], rows: rows.map((r) => [r.sku, r.name, r.qty, r.orders, r.rev]), summary: [{ label: "Products sold", value: rows.length }, { label: "Units", value: rows.reduce((s, r) => s + r.qty, 0) }],
        chart: { labels: rows.slice(0, 10).map((r) => r.sku), values: rows.slice(0, 10).map((r) => r.rev), label: "Revenue by product", money: true } };
    }
    case "categories": {
      const rows = await q<{ cat: string; qty: number; rev: number }>(
        `select coalesce(p.data->>'categoryId','unknown') cat, sum((l->>'qty')::int)::int qty, sum((l->>'lineCents')::int)::int rev from orders o, jsonb_array_elements(o.lines) l left join products p on p.data->>'sku' = l->>'sku' where ${PAID} and ${AT} >= $1 and ${AT} < $2 group by 1 order by rev desc`);
      return { title: "Sales by category", cols: [{ label: "Category" }, { label: "Units sold" }, { label: "Revenue", money: true }], rows: rows.map((r) => [r.cat, r.qty, r.rev]), summary: [{ label: "Categories sold", value: rows.length }], chart: { labels: rows.slice(0, 10).map((r) => r.cat), values: rows.slice(0, 10).map((r) => r.rev), label: "Revenue by category", money: true } };
    }
    case "coupons": {
      const rows = await q<{ code: string; n: number; disc: number; rev: number }>(`select promo_code code, count(*)::int n, sum(discount_cents)::int disc, sum(total_cents)::int rev from orders o where ${PAID} and promo_code is not null and ${AT} >= $1 and ${AT} < $2 group by 1 order by n desc`);
      return { title: "Coupon usage", cols: [{ label: "Code" }, { label: "Orders" }, { label: "Discount given", money: true }, { label: "Order revenue", money: true }], rows: rows.map((r) => [r.code, r.n, r.disc, r.rev]), summary: [{ label: "Coupon orders", value: rows.reduce((s, r) => s + r.n, 0) }, { label: "Discounts", value: rows.reduce((s, r) => s + r.disc, 0), money: true }] };
    }
    case "taxes": {
      const rows = await q<{ st: string; n: number; sales: number; tax: number }>(`select coalesce(shipping_address->>'state','?') st, count(*)::int n, sum(subtotal_cents - discount_cents)::int sales, sum(tax_cents)::int tax from orders o where ${PAID} and ${AT} >= $1 and ${AT} < $2 group by 1 order by tax desc`);
      return { title: "Taxes by state", cols: [{ label: "State" }, { label: "Orders" }, { label: "Taxable sales", money: true }, { label: "Tax collected", money: true }], rows: rows.map((r) => [r.st, r.n, r.sales, r.tax]), summary: [{ label: "Tax collected", value: cur.tax, money: true, prev: prev?.tax }], note: "Not tax advice: figures are for reconciliation only." };
    }
    case "stock": {
      const rows = await q<{ sku: string; name: string; on_hand: number; reserved: number; avail: number; low: number }>(`select i.sku, coalesce(p.data->>'name', i.sku) name, i.on_hand, i.reserved, (i.on_hand - i.reserved - i.safety_stock)::int avail, i.low_stock_threshold low from inventory i left join products p on p.data->>'sku' = i.sku order by avail asc limit 300`, []);
      return { title: "Stock levels", cols: [{ label: "SKU" }, { label: "Product" }, { label: "On hand" }, { label: "Reserved" }, { label: "Available" }, { label: "Status" }], rows: rows.map((r) => [r.sku, r.name, r.on_hand, r.reserved, r.avail, r.avail <= 0 ? "Out of stock" : r.avail <= r.low ? "Low" : "OK"]),
        summary: [{ label: "Out of stock", value: rows.filter((r) => r.avail <= 0).length }, { label: "Low stock", value: rows.filter((r) => r.avail > 0 && r.avail <= r.low).length }, { label: "SKUs tracked", value: rows.length }] };
    }
    case "customers": {
      const rows = await q<{ email: string; name: string; n: number; spent: number }>(`select lower(email) email, max(customer->>'firstName') || ' ' || max(customer->>'lastName') name, count(*)::int n, sum(total_cents - refunded_cents)::int spent from orders o where ${PAID} and ${AT} >= $1 and ${AT} < $2 group by 1 order by spent desc limit 200`);
      const first = (await q<{ n: number }>(`select count(*)::int n from (select lower(email) e, min(${AT}) f from orders o where ${PAID} group by 1) x where f >= $1 and f < $2`)).at(0)?.n ?? 0;
      return { title: "Top customers", cols: [{ label: "Customer" }, { label: "Email" }, { label: "Orders" }, { label: "Spend", money: true }], rows: rows.map((r) => [r.name.trim(), r.email, r.n, r.spent]), summary: [{ label: "Active customers", value: rows.length }, { label: "New customers", value: first }] };
    }
    case "downloads":
      return { title: "Downloads", cols: [{ label: "File" }, { label: "Downloads" }], rows: [], summary: [], note: "This store sells physical products only: there are no downloadable files to report on." };
  }
  return null;
}
