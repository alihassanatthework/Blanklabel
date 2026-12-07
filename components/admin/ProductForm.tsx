import { defaultSeoDescription, defaultSeoTitle } from "@/lib/product-seo";
import { AttrEditor } from "@/components/admin/AttrEditor";
import { Card, Field, btn, input, textarea } from "@/components/admin/kit";
import { MediaGallery, MediaPick } from "@/components/admin/MediaPick";
import { SeoPanel, type SeoData } from "@/components/admin/SeoPanel";
import { ADDONS } from "@/lib/admin/addons";
import { Tabs } from "@/components/admin/Tabs";
import { TierEditor } from "@/components/admin/TierEditor";
import { leafOptions, type AdminProduct } from "@/lib/server/products";
import { getDb } from "@/lib/server/db";
import { saveProductFull } from "@/app/admin/products/actions";
import type { Product } from "@/types";

const sel = (name: string, def: string | undefined, opts: [string, string][], cls = input) => (
  <select name={name} defaultValue={def} className={cls}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
);

export async function ProductForm({ p, admin, status, publishAt, stock, lowStock, tags, id }: {
  p?: Product; admin?: AdminProduct; status?: string; publishAt?: string; stock?: number; lowStock?: number; tags?: string[]; id?: string;
}) {
  const a = admin ?? {};
  const db = await getDb();
  const globals = (await db.query<{ name: string; vals: string[] | null }>(
    "select t.name, (select array_agg(c.name order by c.sort, c.id) from terms c where c.taxonomy = 'attr_term' and c.parent_id = t.id) as vals from terms t where t.taxonomy = 'attribute' order by t.name")).rows.map((r) => ({ name: r.name, values: r.vals ?? [] }));
  const cats = leafOptions();
  const unit = p?.unitName ?? "case";
  const tierRows = [
    ...(p?.tiers ?? []).map((t, i) => ({ label: t.label, qty: t.minQty, price: Math.round((a.basePrices?.[i] ?? t.unitPrice) * t.minQty * 100) / 100 })),
    ...(a.hiddenTiers ?? []).map((t) => ({ label: t.label, qty: t.minQty, price: Math.round(t.unitPrice * t.minQty * 100) / 100, off: true })),
  ].sort((x, y) => x.qty - y.qty);
  const attrRows = (a.attributes ?? []).map((x) => ({ name: x.name, values: x.values.join(" | "), visible: x.visible, variation: x.variation }));
  const dt = (v?: string) => (v ? new Date(v).toISOString().slice(0, 16) : "");
  const chk = (name: string, label: string, on?: boolean) => <label className="flex items-center gap-2"><input type="checkbox" name={name} defaultChecked={on} /> {label}</label>;
  return (
    <form action={saveProductFull} className="grid gap-5 lg:grid-cols-[1fr_300px]">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="min-w-0 space-y-5">
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Product name" className="sm:col-span-2"><input name="name" required defaultValue={p?.name} className={input} /></Field>
            <Field label="URL slug"><input name="slug" defaultValue={p?.slug} className={input} /></Field>
            <Field label="Short name (cards)"><input name="short_name" defaultValue={p?.shortName} className={input} /></Field>
          </div>
          <Field label="Short description" className="mt-3"><textarea name="description" rows={3} defaultValue={p?.description} className={textarea} /></Field>
          <Field label="Description (blank line between paragraphs)" className="mt-3"><textarea name="details" rows={8} defaultValue={p?.details} className={textarea} /></Field>
          <Field label="Feature bullets (one per line)" className="mt-3"><textarea name="features" rows={4} defaultValue={(p?.features ?? []).join("\n")} className={textarea} /></Field>
        </Card>
        <Card title="Product data">
          <Tabs tabs={[{ id: "gen", label: "General" }, { id: "inv", label: "Inventory" }, { id: "ship", label: "Shipping" }, { id: "link", label: "Linked products" }, { id: "attr", label: "Attributes" }, { id: "var", label: "Variations" }, { id: "adv", label: "Advanced" }]}>
            {[
              <div key="gen" className="grid gap-3 sm:grid-cols-2">
                <Field label="Product type" hint="Variable, grouped and external are stored for catalog management; checkout currently sells every product as a standard product.">{sel("type", a.type ?? "simple", [["simple", "Simple product"], ["variable", "Variable product"], ["grouped", "Grouped product"], ["external", "External / affiliate product"]])}</Field>
                <div className="space-y-1 pt-6 text-sm">{chk("virtual", "Virtual (no shipping)", a.virtual)}{chk("downloadable", "Downloadable", a.downloadable)}</div>
                <Field label="Width (in)"><input name="width_in" type="number" step="0.01" defaultValue={p?.widthIn} className={input} /></Field>
                <Field label="Length (in)"><input name="length_in" type="number" step="0.01" defaultValue={p?.lengthIn} className={input} /></Field>
                <Field label="Labels per unit"><input name="labels_per_unit" type="number" defaultValue={p?.labelsPerUnit} className={input} /></Field>
                <Field label="Base unit name (sheet, roll, case, stack)"><input name="unit_name" defaultValue={p?.unitName ?? "case"} className={input} /></Field>
                <Field label="Option label (e.g. Case Quantity)"><input name="option_name" defaultValue={p?.optionName ?? "Quantity"} className={input} /></Field>
                <Field label="Tax status">{sel("tax_status", a.taxStatus, [["taxable", "Taxable"], ["shipping", "Shipping only"], ["none", "None"]])}</Field>
                <Field label="Tax class"><input name="tax_class" defaultValue={a.taxClass} className={input} /></Field>
                <fieldset className="sm:col-span-2 grid gap-3 rounded-[10px] border border-line p-3 sm:grid-cols-3"><legend className="px-1 text-sm font-semibold text-navy-900">Scheduled sale</legend>
                  <Field label="Discount %"><input name="sale_pct" type="number" min={0} max={95} step="0.1" defaultValue={a.sale?.pct ?? ""} className={input} /></Field>
                  <Field label="From"><input name="sale_from" type="date" defaultValue={a.sale?.from} className={input} /></Field>
                  <Field label="To"><input name="sale_to" type="date" defaultValue={a.sale?.to} className={input} /></Field>
                  <p className="text-xs text-ink-600 sm:col-span-3">Takes % off every option price between the dates. It switches on and off automatically.{p?.onSale ? " A sale is running now." : ""}</p></fieldset>
                <Field label="Downloadable files (name | url, one per line)" className="sm:col-span-2"><textarea name="files" rows={2} defaultValue={(a.files ?? []).map((f) => `${f.name} | ${f.url}`).join("\n")} className={textarea} /></Field>
                <Field label="Download limit (0 = unlimited)"><input name="download_limit" type="number" defaultValue={a.downloadLimit} className={input} /></Field>
                <Field label="Download expiry (days, 0 = never)"><input name="download_expiry" type="number" defaultValue={a.downloadExpiry} className={input} /></Field>
              </div>,
              <div key="inv" className="grid gap-3 sm:grid-cols-2">
                <Field label="SKU"><input name="sku" required defaultValue={p?.sku} className={input} /></Field>
                <div className="pt-6 text-sm">{chk("manage_stock", "Manage stock", a.manageStock ?? true)}</div>
                <Field label={`Stock quantity (in ${unit}s)`}><input name="stock" type="number" min={0} defaultValue={stock} className={input} /></Field>
                <Field label="Low stock threshold"><input name="low_stock" type="number" min={0} defaultValue={lowStock ?? 25} className={input} /></Field>
                <Field label="Allow backorders?">{sel("backorders", a.backorders, [["no", "Do not allow"], ["notify", "Allow, but notify customer"], ["yes", "Allow"]])}</Field>
                <div className="pt-6 text-sm">{chk("sold_individually", "Sold individually (limit 1 per order)", a.soldIndividually)}</div>
              </div>,
              <div key="ship" className="grid gap-3 sm:grid-cols-2">
                <Field label="Weight (lb)"><input name="weight" defaultValue={a.weight} className={input} /></Field>
                <Field label="Shipping class"><input name="shipping_class" defaultValue={a.shippingClass} className={input} /></Field>
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">{(["l", "w", "h"] as const).map((k) => <Field key={k} label={`Dimension ${k.toUpperCase()} (in)`}><input name={`dim_${k}`} defaultValue={a.dims?.[k]} className={input} /></Field>)}</div>
              </div>,
              <div key="link" className="grid gap-3">
                <Field label="Upsells / related products (product ids, comma separated)" hint="Shown as related products on the product page."><input name="upsells" defaultValue={(p?.relatedIds ?? []).join(", ")} className={input} /></Field>
                <Field label="Cross-sells (product ids)"><input name="cross_sells" defaultValue={(a.crossSellIds ?? []).join(", ")} className={input} /></Field>
                <Field label="Grouped products (child ids)"><input name="grouped" defaultValue={(a.groupedIds ?? []).join(", ")} className={input} /></Field>
                <Field label="External product URL"><input name="external_url" defaultValue={a.externalUrl} className={input} /></Field>
                <Field label="Button text"><input name="button_text" defaultValue={a.buttonText} className={input} /></Field>
              </div>,
              <AttrEditor key="attr" rows={attrRows} globals={globals} />,
              <TierEditor key="var" rows={tierRows} unit={unit} />,
              <div key="adv" className="grid gap-3 sm:grid-cols-2">
                <Field label="Purchase note (shown after purchase)" className="sm:col-span-2"><textarea name="purchase_note" rows={2} defaultValue={a.purchaseNote} className={textarea} /></Field>
                <Field label="Menu order (lower = earlier)"><input name="menu_order" type="number" defaultValue={p?.sortRank} className={input} /></Field>
                <Field label="Password protect (stored)"><input name="password" defaultValue={a.password} className={input} /></Field>
                <div className="pt-2 text-sm">{chk("reviews_enabled", "Enable reviews", a.reviewsEnabled ?? true)}</div>
              </div>,
            ]}
          </Tabs>
        </Card>
        {ADDONS.seo ? <Card title="SEO"><SeoPanel seo={(a.seo ?? {}) as SeoData} fallbackTitle={p ? defaultSeoTitle(p) : ""} fallbackDesc={p ? defaultSeoDescription(p) : ""} url={`blanklabels.com/product/${p?.slug ?? "…"}`} content={p?.details ?? ""} /></Card> : Object.entries((a.seo ?? {}) as Record<string, unknown>).map(([k, v]) => <input key={k} type="hidden" name={`seo_${k}`} value={v === true ? "on" : String(v)} />)}
        <Card title="Product questions (FAQ)">
          <Field label="One question per block: question on the first line, answer below, blank line between questions. Leave empty to show questions built from the specs.">
            <textarea name="faqs" rows={8} defaultValue={(a.faqs ?? []).map((f) => `${f.q}\n${f.a}`).join("\n\n")} className={textarea} placeholder={"Do these labels need a ribbon?\nNo. Direct thermal labels print with heat only."} />
          </Field>
        </Card>
      </div>
      <aside className="space-y-5">
        <Card title="Publish">
          <div className="space-y-3">
            <Field label="Status">{sel("status", status ?? "draft", [["draft", "Draft"], ["pending", "Pending review"], ["private", "Private"], ["scheduled", "Scheduled"], ["published", "Published"]])}</Field>
            <Field label="Publish at (for Scheduled)"><input name="publish_at" type="datetime-local" defaultValue={dt(publishAt)} className={input} /></Field>
            <Field label="Catalog visibility">{sel("visibility", a.visibility, [["visible", "Shop and search"], ["catalog", "Shop only"], ["search", "Search only"], ["hidden", "Hidden"]])}</Field>
            <div className="text-sm">{chk("featured", "Featured product (best-seller star)", a.featured ?? p?.bestSeller)}</div>
            <button className={btn + " w-full"}>{id ? "Update product" : "Publish product"}</button>
          </div>
        </Card>
        <Card title="Category"><select name="category_id" defaultValue={p?.categoryId} className={input} required><option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Card>
        <Card title="Tags"><input name="tags" defaultValue={(tags ?? []).join(", ")} className={input} placeholder="Comma, separated" aria-label="Tags" /></Card>
        <Card title="Product image"><MediaPick name="image_id" value={a.image ?? null} label="" /></Card>
        <Card title="Product gallery"><MediaGallery name="gallery" value={a.gallery ?? []} label="" /></Card>
      </aside>
    </form>
  );
}
