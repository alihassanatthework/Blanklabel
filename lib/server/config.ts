import "server-only";
import { getDb } from "./db";

/** Typed key/value settings stored in the settings table (group = key). Values merge over defaults. */
export async function cfg<T extends object>(key: string, defaults: T): Promise<T> {
  const db = await getDb();
  const { rows } = await db.query<{ value: Partial<T> }>("select value from settings where key = $1", [key]);
  return { ...defaults, ...(rows[0]?.value ?? {}) };
}
export async function saveCfg(key: string, value: object) {
  const db = await getDb();
  await db.query(
    `insert into settings(key, value) values($1,$2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}

export interface MediaCfg { thumb: number; medium: number; large: number; cropThumb: boolean; byMonth: boolean; maxMb: number }
export const MEDIA_DEFAULTS: MediaCfg = { thumb: 150, medium: 300, large: 1024, cropThumb: true, byMonth: true, maxMb: 4 };

export interface GeneralCfg {
  siteTitle: string; tagline: string; siteUrl: string; adminEmail: string; anyoneCanRegister: boolean; defaultRole: string;
  language: string; timezone: string; dateFormat: string; timeFormat: string; weekStartsOn: number;
}
export const GENERAL_DEFAULTS: GeneralCfg = {
  siteTitle: "BlankLabels.com", tagline: "Made in USA labels", siteUrl: "", adminEmail: "", anyoneCanRegister: false, defaultRole: "subscriber",
  language: "en_US", timezone: "America/New_York", dateFormat: "MMM d, yyyy", timeFormat: "h:mm a", weekStartsOn: 1,
};
export interface ReadingCfg { homepage: "default" | "page"; homepageId: number | null; postsPageId: number | null; postsPerPage: number; feedItems: number; feedFull: boolean; discourage: boolean }
export const READING_DEFAULTS: ReadingCfg = { homepage: "default", homepageId: null, postsPageId: null, postsPerPage: 10, feedItems: 10, feedFull: false, discourage: false };
export interface DiscussionCfg {
  allowComments: boolean; requireNameEmail: boolean; requireLogin: boolean; closeAfterDays: number; threadDepth: number; perPage: number;
  emailOnComment: boolean; emailOnHeld: boolean; holdLinks: number; moderationKeywords: string; blocklist: string; approvedAuthorRule: boolean; avatars: boolean;
}
export const DISCUSSION_DEFAULTS: DiscussionCfg = {
  allowComments: true, requireNameEmail: true, requireLogin: false, closeAfterDays: 0, threadDepth: 3, perPage: 20, emailOnComment: false, emailOnHeld: true,
  holdLinks: 2, moderationKeywords: "", blocklist: "", approvedAuthorRule: true, avatars: true,
};
export interface PermalinkCfg { posts: "plain" | "date" | "name"; categoryBase: string; tagBase: string; productBase: string; productCategoryBase: string }
export const PERMALINK_DEFAULTS: PermalinkCfg = { posts: "name", categoryBase: "category", tagBase: "tag", productBase: "product", productCategoryBase: "shop" };
export interface PrivacyCfg { policyPageId: number | null }
export interface WritingCfg { defaultPostCategory: number | null; defaultFormat: string }
