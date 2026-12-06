import { ImageResponse } from "next/og";

export const runtime = "nodejs";

/** GET /og?title=&sub= - 1200x630 share image (Facebook, LinkedIn, X, iMessage) for pages without a photo. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const title = (q.get("title") || "Made in USA Shipping & Thermal Labels").slice(0, 90);
  const sub = (q.get("sub") || "Factory-direct from Charlotte, NC · Free US shipping").slice(0, 90);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0B1F3A", color: "#fff", padding: "64px 72px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, fontWeight: 700 }}>
          <div style={{ width: 48, height: 48, borderRadius: 10, background: "#14B8A6", display: "flex" }} />
          BlankLabels.com
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: title.length > 50 ? 58 : 72, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
          <div style={{ fontSize: 30, color: "#9FB3C8" }}>{sub}</div>
        </div>
        <div style={{ display: "flex", gap: 28, fontSize: 26, color: "#CFE0F0" }}>
          <span>Made in USA</span><span>·</span><span>Free US shipping</span><span>·</span><span>Price Beat Promise</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}
