"use server";

import { revalidateTag } from "next/cache";
import { requireStaff } from "@/lib/server/auth";
import { parseCsv } from "@/lib/server/csv";
import { getDb } from "@/lib/server/db";
import { audit } from "@/lib/server/http";
import { bool, flash, str } from "@/lib/server/kit";
import { IMPORT_FIELDS, importRow } from "@/lib/server/products-import";

export async function importPreview(fd: FormData) {
  const user = await requireStaff("products");
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) flash("/admin/products/import", "Choose a CSV file.", "error");
  if ((file as File).size > 2 * 1024 * 1024) flash("/admin/products/import", "The file is larger than 2 MB.", "error");
  const rows = parseCsv(await (file as File).text());
  if (rows.length < 2) flash("/admin/products/import", "The file has no data rows.", "error");
  if (rows.length > 5001) flash("/admin/products/import", "Import at most 5,000 rows at a time.", "error");
  const db = await getDb();
  const r = await db.query<{ id: number }>("insert into jobs(name, payload, status) values('import-products', $1::jsonb, 'pending') returning id", [JSON.stringify({ headers: rows[0], rows: rows.slice(1), update: bool(fd, "update"), by: user.id })]);
  flash(`/admin/products/import?job=${r.rows[0].id}`, `Read ${rows.length - 1} rows. Check the column mapping, then run the import.`, "info");
}

export async function importRun(fd: FormData) {
  const user = await requireStaff("products");
  const id = Number(fd.get("job"));
  const db = await getDb();
  const job = (await db.query<{ payload: { headers: string[]; rows: string[][]; update: boolean } }>("select payload from jobs where id = $1 and name = 'import-products' and status = 'pending'", [id])).rows[0];
  if (!job) flash("/admin/products/import", "Import not found or already run.", "error");
  const map: Record<string, number> = {};
  for (const f of IMPORT_FIELDS) map[f.key] = Number(fd.get(`map_${f.key}`));
  if (!(map.sku >= 0)) flash(`/admin/products/import?job=${id}`, "Map the SKU column.", "error");
  const update = bool(fd, "update");
  const result = { created: 0, updated: 0, skipped: 0, errors: [] as { row: number; sku: string; error: string }[] };
  await db.query("update jobs set status = 'running', attempts = attempts + 1 where id = $1", [id]);
  for (const [i, cells] of job.payload.rows.entries()) {
    const r: Record<string, string> = {};
    for (const f of IMPORT_FIELDS) r[f.key] = map[f.key] >= 0 ? (cells[map[f.key]] ?? "").trim() : "";
    try { result[await importRow(r, update, user.id)]++; }
    catch (e) { result.errors.push({ row: i + 2, sku: r.sku ?? "", error: e instanceof Error ? e.message.slice(0, 160) : "Failed" }); }
  }
  await db.query("update jobs set status = 'completed', result = $2::jsonb, finished_at = now(), payload = '{}'::jsonb where id = $1", [id, JSON.stringify(result)]);
  revalidateTag("catalog");
  await audit(user.id, "product.import", "product", String(id), undefined, { ...result, errors: result.errors.length });
  flash(`/admin/products/import?done=${id}`, `Import finished: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped, ${result.errors.length} errors.`, result.errors.length ? "warn" : "ok");
}
