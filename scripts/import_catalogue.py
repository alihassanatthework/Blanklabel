#!/usr/bin/env python3
"""Builds data/products.json from the client's product spreadsheet.

Usage:  python scripts/import_catalogue.py "<path to Blank lable data .xlsx>"
        node scripts/normalize-catalogue.mjs     # then: options in sheets, live-store wording, verified live prices
Needs:  pip install openpyxl

What the spreadsheet gives us per product: SKU, title, a price RANGE ("from" - "to"), the list of quantity options
and a free-text description. It does NOT give a price per quantity option, so tier prices are ESTIMATED:
the smallest option is priced at the sheet's lowest price and the largest option at the sheet's highest price
(total), with the options in between on a smooth falling per-unit curve. Every product is flagged
`assumed: true` / `isDemoPrice: true` so the site and admin can show that the tier prices still need confirming.
"""
import json
import math
import re
import sys
from datetime import date, timedelta
from pathlib import Path

import openpyxl

SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r"C:\Users\pc\Downloads\Blank lable data .xlsx")
OUT = Path(__file__).resolve().parent.parent / "data" / "products.json"

PREFIX = {
    "BL-DTF": ("direct-thermal-fanfold", "fanfold", "direct-thermal"),
    "BL-TTF": ("thermal-transfer-fanfold", "fanfold", "thermal-transfer"),
    "BL-DTR": ("direct-thermal-rolls", "roll", "direct-thermal"),
    "BL-TTR": ("thermal-transfer-rolls", "roll", "thermal-transfer"),
    "BL-INT": ("integrated-shipping-labels", "integrated", "laser-inkjet"),
    "BL-SL": ("sheet-labels", "sheet", "laser-inkjet"),
}
# Packs of 25 sheets are the sellable unit for sheet products (every sheet option is a multiple of 25).
SHEET_PACK = 25
TOP_CASES = 60  # preferred top option when listed (see tiers_for)
# No sales data exists yet. These mirror the demo's "best seller" picks so the home page rails are not empty.
BEST = {
    "BL-INT-PP": "shipping", "BL-INT-FE": "shipping", "BL-INT-CNS": "shipping",
    "BL-DTF-40060": "shipping", "BL-DTR-1-40060": "shipping",
    "BL-TTF-40060": "barcode", "BL-TTR-3-40060": "barcode", "BL-DTR-3-40060": "barcode",
    "BL-SL-30": "sheets", "BL-SL-6": "sheets", "BL-SL-1V": "sheets", "BL-SL-2H": "sheets",
}


def clean(s: str) -> str:
    s = (s or "").replace("\r", "")
    s = re.sub(r"[\t ]+", " ", s)
    return re.sub(r"\n{3,}", "\n\n", s).strip()


def one_line(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").replace('"', " ").strip()).strip()


def num(s: str) -> float:
    return float(s.replace(",", ""))


def slugify(s: str) -> str:
    s = s.lower().replace("″", "").replace("”", "").replace('"', "")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def size_str(w: float, l: float) -> str:
    f = lambda v: ("%g" % v)
    return f"{f(w)}x{f(l)}"


def parse_rows():
    ws = openpyxl.load_workbook(SRC, data_only=True).active
    raw = []
    for r in ws.iter_rows(min_row=4, values_only=True):
        cells = ["" if c is None else str(c) for c in r[:7]]
        text = " ".join(cells)
        m = re.search(r"SKU:\s*(BL-[A-Z0-9-]+)", text)
        if not m:
            continue
        sku = m.group(1)
        # SKU and title sit in column C/D but are swapped in a few rows; the title is the other cell.
        c2, c3 = cells[2], cells[3]
        title = c3 if re.search(r"SKU:", c2) else c2
        if re.search(r"SKU:", title):
            title = c2 if re.search(r"SKU:", c3) else c3
        money = re.findall(r"\$([\d,]+\.\d{2})", cells[4])
        raw.append(
            {
                "sku": sku,
                "title": one_line(title),
                "min": num(money[0]),
                "max": num(money[1]),
                "options": cells[5],
                "desc": clean(cells[6]),
            }
        )
    return raw


def tiers_for(p, kind):
    """Returns (tiers, extra_note)."""
    lo, hi = p["min"], p["max"]
    if kind == "case":
        cases = sorted({int(x.replace(",", "")) for x in re.findall(r"(\d[\d,]*)\s+Cases?", p["options"])})
        # The sheet's highest price belongs to the largest pallet option. 120-case options (TT fanfold) are the
        # exception: their price ratio only fits 60 cases, so 120 is left as a contact-us quantity.
        top = TOP_CASES if TOP_CASES in cases else max(cases)
        extra = [c for c in cases if c > top]
        qtys = [c for c in cases if c <= top]
        label = lambda q: "1 case" if q == 1 else (f"{q} cases (1 pallet)" if q >= 30 else f"{q} cases")
        to_units = lambda q: q
        note = f"{extra[-1]} cases ({extra[-1] // 60} pallets) - contact us for pricing" if extra else ""
    else:
        opts = re.findall(r"([\d,]+)\s+Sheets?(?:\s*\(([^)]*)\))?", p["options"])
        sheets = [(int(a.replace(",", "")), b) for a, b in opts]
        sheets = sorted({s: b for s, b in sheets}.items())
        qtys = [s // SHEET_PACK for s, _ in sheets]
        names = {s // SHEET_PACK: (f"{s:,} sheets" + (f" ({b.lower()})" if b else "")) for s, b in sheets}
        top = qtys[-1]
        label = lambda q: names[q]
        note = ""
    unit_hi = hi / top
    tiers = []
    for q in qtys:
        if q == 1:
            u = lo
        elif q == top:
            u = unit_hi
        else:
            u = lo * (unit_hi / lo) ** (math.log(q) / math.log(top))
        tiers.append({"minQty": q, "unitPrice": round(u, 6), "label": label(q)})
    for a, b in zip(tiers, tiers[1:]):  # never let a bigger quantity cost more per unit
        b["unitPrice"] = min(b["unitPrice"], a["unitPrice"])
    return tiers, note


def build(raw):
    seen, rows = set(), []
    dupes = []
    for r in raw:
        if r["sku"] in seen:
            dupes.append(r["sku"])
            continue
        seen.add(r["sku"])
        rows.append(r)

    products, slugs = [], set()
    start = date(2024, 1, 1)
    for i, r in enumerate(rows):
        sku, title, desc = r["sku"], r["title"], r["desc"]
        pre = "-".join(sku.split("-")[:2])
        cat, fmt, mat = PREFIX[pre]
        low = sku.lower()
        wl = re.search(r"(\d+(?:\.\d+)?)″?\s*x\s*(\d+(?:\.\d+)?)", title.replace('"', "″"))
        core = None
        rolls_per_case = None
        labels_per_sheet = None
        width = length = 0.0
        specs, features = {}, []

        if fmt == "fanfold":
            width, length = float(wl.group(1)), float(wl.group(2))
            per_stack = int(re.search(r"([\d,]+) Labels per Stack", desc).group(1).replace(",", ""))
            m = re.search(r"([\d,]+) Labels per Case", desc)
            per_case = int(m.group(1).replace(",", "")) if m else per_stack * 2
            lpu, unit = per_case, "case"
            specs = {"Format": "Fanfold (z-folded stack)", "Labels per stack": f"{per_stack:,}", "Labels per case": f"{per_case:,}", "Stacks per case": str(per_case // per_stack)}
            printers = ["rollo", "zebra", "eltron", "munbyn", "brother"] if (width, length) == (4, 6) and mat == "direct-thermal" else ["zebra", "eltron"]
            if mat == "thermal-transfer":
                printers = ["zebra"]
        elif fmt == "roll":
            width, length = float(wl.group(1)), float(wl.group(2))
            core = 3 if "-3-" in sku else 1
            per_roll = int(re.search(r"([\d,]+) Labels per Roll", desc).group(1).replace(",", ""))
            m = re.search(r"(\d+) Rolls? (?:per|in) (?:a )?Case", title + " " + desc, re.I)
            rolls_per_case = int(m.group(1)) if m else None
            rolls_inferred = False
            if rolls_per_case is None and core == 1 and width == 4:
                # The sheet states 16 rolls/case for 4x1 on 1" cores but omits it for the other 4"-wide sizes; assume the same.
                rolls_per_case, rolls_inferred = 16, True
            m2 = re.search(r"([\d,]+) Labels per Case", desc)
            if m2:
                lpu = int(m2.group(1).replace(",", ""))
            elif rolls_per_case:
                lpu = per_roll * rolls_per_case
            else:
                lpu = per_roll  # rolls per case not stated in the sheet
            unit = "case"
            specs = {"Format": "Roll", "Core": f'{core}"', "Labels per roll": f"{per_roll:,}"}
            if rolls_per_case:
                specs["Rolls per case"] = str(rolls_per_case) + (" (to be confirmed)" if rolls_inferred else "")
                specs["Labels per case"] = f"{lpu:,}"
            else:
                specs["Rolls per case"] = "See product description"
            if core == 3:
                printers = ["zebra"]
            elif (width, length) == (4, 6) and mat == "direct-thermal":
                printers = ["rollo", "zebra", "eltron", "munbyn", "dymo-4xl", "brother"]
            else:
                printers = ["zebra", "eltron", "rollo"]
        elif fmt == "integrated":
            m = re.search(r"Label Size:\s*(\d+(?:\.\d+)?)″\s*x\s*(\d+(?:\.\d+)?)", desc)
            width, length = float(m.group(1)), float(m.group(2))
            labels_per_sheet = 1
            lpu, unit, printers = SHEET_PACK, "pack", ["laser-inkjet"]
            specs = {"Format": "Integrated sheet (label + paper receipt)", "Label size": f'{m.group(1)}" x {m.group(2)}"', "Sheet size": '8.5" x 11"', "Labels per sheet": "1 label + 1 receipt"}
        else:  # sheet labels
            mps = re.search(r"(\d+)\s+(?:Round Corner\s+)?Labels?\s+[Pp]er\s+(?:Page|Sheet)", title) or re.search(r"(\d+)\s+per\s+Page", title) or re.search(r"(\d+) Labels per [Ss]heet", desc)
            labels_per_sheet = int(mps.group(1)) if mps else 1
            mc = re.search(r"(\d*\.?\d+)″\s*(?:\(3/4″\)\s*)?Circles?", title)
            md = re.search(r"(\d*\.?\d+)″\s*x\s*(\d*\.?\d+)″?\s*$", title) or re.search(r"(\d*\.?\d+)″\s*x\s*(\d*\.?\d+)", title.split("–")[-1])
            if mc:
                width = length = float(mc.group(1))
            elif md and "CD" not in title:
                width, length = float(md.group(1)), float(md.group(2))
            else:
                width, length = 8.5, 11.0  # CD/DVD sheets: sheet size (label diameter is not in the data)
            lpu, unit, printers = labels_per_sheet * SHEET_PACK, "pack", ["laser-inkjet"]
            specs = {"Format": "Sheet", "Sheet size": '8.5" x 11"', "Labels per sheet": str(labels_per_sheet)}
            if not mc and not (md and "CD" not in title):
                specs["Label type"] = "CD / DVD"
            else:
                specs["Label size"] = (f'{width:g}" circle' if mc else f'{width:g}" x {length:g}"')

        tiers, pallet_note = tiers_for(r, "case" if unit == "case" else "sheet")
        if unit == "pack":
            specs["Sheets per pack"] = str(SHEET_PACK)
            specs["Selling unit"] = f"Pack of {SHEET_PACK} sheets; choose a quantity tier below"
        if pallet_note:
            specs["Larger orders"] = pallet_note
        specs["Material"] = {"direct-thermal": "Direct thermal paper (no ribbon)", "thermal-transfer": "Thermal transfer paper (ribbon required)", "laser-inkjet": "Laser/inkjet label paper"}[mat]
        specs["Adhesive"] = "Permanent, BPA free" if mat != "laser-inkjet" else "Permanent"
        if fmt in ("fanfold", "roll"):
            specs["Perforated"] = "Yes, between each label" if "Perforated" in desc else "No"
        m = re.search(r"Compatible Templates:\s*([^\n]+)", desc)
        if m:
            specs["Compatible templates"] = m.group(1).strip()
        specs["SKU"] = sku

        # Full description from the sheet, tidied into paragraphs; integrated ones come as one run-on line.
        if fmt == "integrated" and desc.count("\n") < 4:
            desc = re.sub(r" (Label Size:|Labels & Paper Receipts per Sheet:|Sheet Size:|Type:|Each Sheet Contains|Made for|Compatible with|BlankLabels\.com does not)", r"\n\1", desc)
        paras = [ln.strip() for ln in desc.split("\n") if ln.strip()]
        paras = [p for p in paras if not re.fullmatch(r"SKU\s*:.*", p)]
        # Row for BL-SL-CDM carries another product's description in the sheet; rebuild it from its sibling.
        if sku == "BL-SL-CDM" and paras and "CD" not in paras[0]:
            paras = ["CD/DVD Labels Memorex Style", "2 Labels per sheet", "Large Center Holes with Standard Memorex-style layout", "We manufacture all of our labels with a high quality USA made material"]
        details = "\n\n".join(paras)
        matname = {"direct-thermal": "direct thermal", "thermal-transfer": "thermal transfer", "laser-inkjet": "laser/inkjet"}[mat]
        if fmt == "fanfold":
            description = f'{width:g}" x {length:g}" {matname} fanfold labels: {per_stack:,} per stack, {lpu:,} per case. Perforated between each label.' + (" Ribbon required." if mat == "thermal-transfer" else " No ribbon needed.")
        elif fmt == "roll":
            description = f'{width:g}" x {length:g}" {matname} roll labels on {core}" cores: {per_roll:,} per roll' + (f", {rolls_per_case} rolls ({lpu:,} labels) per case." if rolls_per_case else ".") + (" Ribbon required." if mat == "thermal-transfer" else " No ribbon needed.")
        elif fmt == "integrated":
            description = f'Integrated 8.5" x 11" sheets with one {width:g}" x {length:g}" shipping label and one paper receipt, for any laser or inkjet printer.'
        else:
            what = "CD/DVD labels" if "CD" in title else (f'{width:g}" circle labels' if re.search(r"Circle", title) else f'{width:g}" x {length:g}" labels')
            if labels_per_sheet == 1 and (width, length) == (8.5, 11.0):
                description = 'One full-page 8.5" x 11" label per sheet, for any laser or inkjet printer.'
            else:
                description = f'{labels_per_sheet} {what} per 8.5" x 11" sheet, for any laser or inkjet printer.'
        skip = re.compile(r"^(BlankLabels\.com does not|Avery|Compatible Templates|Compatible Software|\*\*)", re.I)
        features = [p for p in paras[1:] if len(p) <= 110 and not skip.match(p)][:6]
        features.append("Made in Charlotte, NC")

        name = title
        short = {
            "fanfold": f"{size_str(width, length)} {'DT' if mat == 'direct-thermal' else 'TT'} Fanfold",
            "roll": f"{size_str(width, length)} {'DT' if mat == 'direct-thermal' else 'TT'} Roll {core}in" + (" No Perf" if sku.endswith("-NP") else ""),
            "integrated": name.replace(" with Paper Receipts", "").replace(" with Paper Receipt", ""),
            "sheet": f"{labels_per_sheet}-up " + (f'{width:g}" circles' if re.search(r"Circle", title) else ("CD/DVD" if "CD" in title else size_str(width, length))),
        }[fmt]

        slug = slugify(name)
        if slug in slugs:
            slug = f"{slug}-{low.replace('bl-', '')}"
        slugs.add(slug)
        uses = ["shipping"] if fmt == "integrated" else (["shipping"] if (width, length) in ((4, 6), (4, 6.5), (4, 8), (4, 5)) else ["address"] if fmt == "sheet" and labels_per_sheet and labels_per_sheet > 4 else ["shipping"] if fmt == "sheet" else ["barcode"])
        bs = BEST.get(sku)
        products.append(
            {
                "id": "p-" + low.replace("bl-", ""),
                "sku": sku,
                "slug": slug,
                "name": name,
                "shortName": short,
                "categoryId": cat,
                "format": fmt,
                "material": mat,
                "widthIn": width,
                "lengthIn": length,
                "coreIn": core,
                "labelsPerUnit": lpu,
                "unitName": unit,
                **({"labelsPerSheet": labels_per_sheet} if labels_per_sheet else {}),
                **({"rollsPerCase": rolls_per_case} if rolls_per_case else {}),
                "printers": printers,
                "tiers": tiers,
                "uses": uses,
                "description": description,
                "details": details,
                "features": features,
                "specs": specs,
                "badges": ["made-in-usa"] + (["best-seller"] if bs else []),
                "bestSeller": bool(bs),
                **({"bestSellerGroup": bs} if bs else {}),
                "rating": 0,
                "reviewCount": 0,
                "assumed": True,
                "relatedIds": [],
                "sortRank": 0,
                "createdAt": (start + timedelta(days=i)).isoformat(),
                "isDemoPrice": True,
                "_priceRange": [r["min"], r["max"]],
            }
        )

    # Related products = neighbours in the same category; rank best sellers first, then sheet order.
    by_cat = {}
    for p in products:
        by_cat.setdefault(p["categoryId"], []).append(p)
    for group in by_cat.values():
        for j, p in enumerate(group):
            p["relatedIds"] = [q["id"] for q in (group[j + 1 :] + group[:j])[:3]]
    ordered = sorted(products, key=lambda p: (not p["bestSeller"], products.index(p)))
    for rank, p in enumerate(ordered, 1):
        p["sortRank"] = rank
    return products, dupes


def main():
    raw = parse_rows()
    products, dupes = build(raw)
    for p in products:
        p.pop("_priceRange", None)
    OUT.write_text(json.dumps(products, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"rows read: {len(raw)}  unique SKUs written: {len(products)}  duplicate rows skipped: {len(dupes)} {sorted(set(dupes))}")
    counts = {}
    for p in products:
        counts[p["categoryId"]] = counts.get(p["categoryId"], 0) + 1
    for k, v in counts.items():
        print(f"  {k:30s} {v}")
    print("rolls without a stated rolls-per-case:", [p["sku"] for p in products if p["format"] == "roll" and not p.get("rollsPerCase")])


if __name__ == "__main__":
    main()
