import { NextResponse } from "next/server";
import { can, getCurrentUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { audit, fail, sameOrigin } from "@/lib/server/http";
import { likeOf } from "@/lib/server/kit";
import { isImage, mediaUrl, saveUpload } from "@/lib/server/media";

export const runtime = "nodejs";

async function guard() {
  const user = await getCurrentUser();
  return user && (await can(user, "media")) ? user : null;
}

/** GET: list for the media picker / grid. POST: multipart upload (field "files"). */
export async function GET(req: Request) {
  if (!(await guard())) return fail(401, "Not allowed");
  const u = new URL(req.url);
  const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
  const per = Math.min(60, Number(u.searchParams.get("per")) || 30);
  const q = u.searchParams.get("q")?.trim() ?? "";
  const type = u.searchParams.get("type") ?? "";
  const where = ["status = 'active'"];
  const params: unknown[] = [];
  if (q) { params.push(likeOf(q)); where.push(`(title ilike $${params.length} or filename ilike $${params.length} or alt ilike $${params.length})`); }
  if (type === "image") where.push("mime like 'image/%'");
  if (type === "document") where.push("mime not like 'image/%' and mime not like 'video/%'");
  if (type === "video") where.push("mime like 'video/%'");
  const db = await getDb();
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from media where ${where.join(" and ")}`, params)).rows[0].n;
  const { rows } = await db.query<{ id: number; title: string; filename: string; mime: string; size: number; width: number | null; height: number | null; alt: string }>(
    `select id, title, filename, mime, size, width, height, alt from media where ${where.join(" and ")} order by id desc limit ${per} offset ${(page - 1) * per}`, params);
  return NextResponse.json({
    total, page, per,
    items: rows.map((r) => ({ ...r, url: mediaUrl(r.id), thumb: isImage(r.mime) ? mediaUrl(r.id, "thumb") : null, medium: isImage(r.mime) ? mediaUrl(r.id, "medium") : null })),
  });
}

export async function POST(req: Request) {
  const user = await guard();
  if (!user) return fail(401, "Not allowed");
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked");
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) return fail(400, "No files");
  const out: { id?: number; name: string; error?: string }[] = [];
  for (const f of files.slice(0, 20)) {
    try {
      const id = await saveUpload(f, user.id);
      await audit(user.id, "media.upload", "media", String(id), undefined, { name: f.name, size: f.size });
      out.push({ id, name: f.name });
    } catch (e) {
      out.push({ name: f.name, error: e instanceof Error ? e.message : "Upload failed" });
    }
  }
  return NextResponse.json({ results: out });
}
