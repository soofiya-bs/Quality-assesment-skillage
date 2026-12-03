import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { admins, loginAttempts, sessions } from "../db/schema";
import { verifyPassword } from "../password";

export const COOKIE = "sk_admin";
const SESSION_DAYS = 7;
const MAX_FAILS = 8;
const FAIL_WINDOW_MIN = 15;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export type Admin = { id: number; email: string };

export async function getAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: admins.id, email: admins.email })
    .from(sessions)
    .innerJoin(admins, eq(admins.id, sessions.adminId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
}

/** For admin pages: sends visitors who are not signed in to the login page. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export type LoginResult = { ok: true } | { ok: false; error: string; status: number };

export async function login(emailRaw: string, password: string): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase().slice(0, 200);
  const db = await getDb();
  const since = new Date(Date.now() - FAIL_WINDOW_MIN * 60_000);
  const [{ n }] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.email, email), eq(loginAttempts.ok, false), gt(loginAttempts.at, since)));
  if (n >= MAX_FAILS) {
    return { ok: false, status: 429, error: `Too many attempts. Try again in ${FAIL_WINDOW_MIN} minutes.` };
  }

  const [admin] = await db.select().from(admins).where(eq(admins.email, email));
  const ok = !!admin && (await verifyPassword(password, admin.passwordHash));
  await db.insert(loginAttempts).values({ email, ok });
  // Housekeeping: forget old attempts and expired sessions.
  await db.delete(loginAttempts).where(lt(loginAttempts.at, new Date(Date.now() - 86_400_000)));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  if (!ok || !admin) return { ok: false, status: 401, error: "Wrong email or password." };

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ tokenHash: sha256(token), adminId: admin.id, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  }
  jar.delete(COOKIE);
}

/** Signs out every other device after a password change. */
export async function dropOtherSessions(adminId: number) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  const db = await getDb();
  const keep = sha256(token);
  const all = await db.select({ t: sessions.tokenHash }).from(sessions).where(eq(sessions.adminId, adminId));
  for (const s of all) if (s.t !== keep) await db.delete(sessions).where(eq(sessions.tokenHash, s.t));
}
