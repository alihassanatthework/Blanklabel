import "server-only";
import { cfg } from "./config";
import { DISCUSSION_DEFAULTS } from "./config";
import { getDb } from "./db";

/** Decide the initial status of a new comment from the Discussion settings (spam words, moderation words, links, approved-author rule). */
export async function classifyComment(author: string, email: string, content: string): Promise<"approved" | "pending" | "spam"> {
  const s = await cfg("discussion", DISCUSSION_DEFAULTS);
  const text = `${author} ${email} ${content}`.toLowerCase();
  const words = (v: string) => v.split(/\r?\n/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (words(s.blocklist).some((w) => text.includes(w))) return "spam";
  if (words(s.moderationKeywords).some((w) => text.includes(w))) return "pending";
  const links = (content.match(/https?:\/\//gi) ?? []).length;
  if (s.holdLinks > 0 && links >= s.holdLinks) return "pending";
  if (s.approvedAuthorRule) {
    const db = await getDb();
    const prior = await db.query("select 1 from comments where lower(email) = $1 and status = 'approved' limit 1", [email.toLowerCase()]);
    return prior.rows[0] ? "approved" : "pending";
  }
  return "approved";
}
