import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "./db";
import { newToken, sha256 } from "./password";

export type Role = "customer" | "content" | "fulfilment" | "manager" | "admin";
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  company: string | null;
  role: Role;
  emailVerified: boolean;
  savedPrinters: string[];
}

const COOKIE = "bl_session";
const SESSION_DAYS = 30;
const prod = process.env.NODE_ENV === "production";

export async function startSession(userId: string) {
  const db = await getDb();
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query("insert into sessions(token_hash, user_id, expires_at) values($1,$2,$3)", [sha256(token), userId, expires]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: prod, sameSite: "lax", path: "/", expires });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.query("delete from sessions where token_hash = $1", [sha256(token)]);
  }
  jar.delete(COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const { rows } = await db.query<{
    id: string;
    email: string;
    name: string;
    phone: string | null;
    company: string | null;
    role: Role;
    email_verified: boolean;
    saved_printers: string[];
  }>(
    `select u.id, u.email, u.name, u.phone, u.company, u.role, u.email_verified, u.saved_printers
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
  const u = rows[0];
  return u
    ? { id: u.id, email: u.email, name: u.name, phone: u.phone, company: u.company, role: u.role, emailVerified: u.email_verified, savedPrinters: u.saved_printers }
    : null;
}

/** Permissions by area (plan 10.3). Checked on the server for every admin page and action. */
const ACCESS: Record<string, Role[]> = {
  dashboard: ["admin", "manager", "fulfilment", "content"],
  products: ["admin", "manager"],
  orders: ["admin", "manager", "fulfilment"],
  refunds: ["admin", "manager"],
  inventory: ["admin", "manager", "fulfilment"],
  customers: ["admin", "manager"],
  promos: ["admin", "manager"],
  messages: ["admin", "manager"],
  content: ["admin", "manager", "content"],
  settings: ["admin"],
};
export type Area = keyof typeof ACCESS;
export const canAccess = (role: Role | undefined, area: Area) => !!role && ACCESS[area].includes(role);

/** Use in admin pages / server actions. Redirects to login when signed out; 404 when the role lacks access. */
export async function requireStaff(area: Area): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (!canAccess(user.role, area)) notFound(); // do not reveal that /admin exists to non-staff
  return user;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
