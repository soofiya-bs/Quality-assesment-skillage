import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { and, count, eq, gt, lt, ne } from 'drizzle-orm';
import { cookies, headers } from 'next/headers';
import { z } from 'zod';
import { db, schema } from '../db';

const { admins, sessions, loginAttempts } = schema;
const COOKIE = 'skillage_admin', HOURS = 12, MAX_FAILS = 8, LOCK_MINUTES = 10;

export interface Admin { id: string; name: string; email: string }
export class AuthError extends Error {}

export const Password = z.string().min(8, 'Use a password of at least 8 characters.').max(200);
export const NewAdmin = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(80),
  email: z.email('Enter a valid email address.').max(200).transform((e) => e.toLowerCase()),
  password: Password,
});

const derive = promisify(scrypt) as (p: string, salt: Buffer, len: number) => Promise<Buffer>;
async function hash(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}
async function verify(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(await derive(password, salt, 64), key);
}
const NOBODY = `${'0'.repeat(32)}:${'0'.repeat(128)}`; // same work for an unknown email, so timing reveals nothing
const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');

async function startSession(adminId: string) {
  const token = randomBytes(32).toString('base64url'), expiresAt = new Date(Date.now() + HOURS * 3600_000);
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, new Date())),
    db.insert(sessions).values({ tokenHash: tokenHash(token), adminId, expiresAt }),
  ]);
  const secure = (await headers()).get('x-forwarded-proto')?.startsWith('https') ?? false;
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, path: '/', expires: expiresAt });
}

export async function currentAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db.select({ id: admins.id, name: admins.name, email: admins.email }).from(sessions)
    .innerJoin(admins, eq(admins.id, sessions.adminId))
    .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
}

export async function login(email: string, password: string) {
  const key = email.trim().toLowerCase().slice(0, 200);
  const [attempt] = await db.select().from(loginAttempts).where(eq(loginAttempts.email, key));
  const active = attempt && attempt.until > new Date() ? attempt.count : 0;
  if (active >= MAX_FAILS) throw new AuthError(`Too many wrong attempts. Try again in ${LOCK_MINUTES} minutes.`);
  const [admin] = await db.select().from(admins).where(eq(admins.email, key));
  if (!(await verify(password.slice(0, 200), admin?.passwordHash ?? NOBODY)) || !admin) {
    const values = { email: key, count: active + 1, until: new Date(Date.now() + LOCK_MINUTES * 60_000) };
    await db.batch([
      db.delete(loginAttempts).where(lt(loginAttempts.until, new Date())),
      db.insert(loginAttempts).values(values).onConflictDoUpdate({ target: loginAttempts.email, set: values }),
    ]);
    throw new AuthError('Wrong email or password.');
  }
  await db.delete(loginAttempts).where(eq(loginAttempts.email, key));
  await startSession(admin.id);
}

export async function logout() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
  jar.delete(COOKIE);
}

/* ---------- First account ---------- */

export async function setupState(): Promise<{ needed: boolean; keyRequired: boolean; allowed: boolean }> {
  const [{ n }] = await db.select({ n: count() }).from(admins);
  // scripts/start.mjs sets LOCAL_SETUP only when the server accepts connections from this computer alone.
  const host = (await headers()).get('host') ?? '';
  const local = process.env.LOCAL_SETUP === '1' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return { needed: n === 0, keyRequired: !local, allowed: local || !!process.env.SETUP_KEY };
}

export async function createFirstAdmin(input: z.infer<typeof NewAdmin>, setupKey: string) {
  const s = await setupState();
  if (!s.needed) throw new AuthError('An admin account already exists. Sign in instead.');
  if (!s.allowed) throw new AuthError('Create the first account on the computer that runs the app, or set SETUP_KEY.');
  if (s.keyRequired) {
    const a = createHash('sha256').update(setupKey).digest(), b = createHash('sha256').update(process.env.SETUP_KEY!).digest();
    if (!timingSafeEqual(a, b)) throw new AuthError('Wrong setup key.');
  }
  await startSession(await insertAdmin(input));
}

/* ---------- Team ---------- */

async function insertAdmin(input: z.infer<typeof NewAdmin>): Promise<string> {
  const id = randomUUID();
  const added = await db.insert(admins).values({ id, name: input.name, email: input.email, passwordHash: await hash(input.password), createdAt: new Date() })
    .onConflictDoNothing().returning({ id: admins.id });
  if (!added.length) throw new AuthError('An account with this email already exists.');
  return id;
}

export const addAdmin = insertAdmin;
export const listAdmins = () => db.select({ id: admins.id, name: admins.name, email: admins.email }).from(admins).orderBy(admins.name);

export async function removeAdmin(id: string, me: Admin) {
  if (id === me.id) throw new AuthError('You cannot remove your own account.');
  await db.batch([db.delete(sessions).where(eq(sessions.adminId, id)), db.delete(admins).where(eq(admins.id, id))]);
}

/** Changes the password and signs this account out everywhere else. */
export async function changePassword(me: Admin, current: string, next: string) {
  const [admin] = await db.select().from(admins).where(eq(admins.id, me.id));
  if (!admin || !(await verify(current.slice(0, 200), admin.passwordHash))) throw new AuthError('The current password is wrong.');
  const token = (await cookies()).get(COOKIE)?.value ?? '';
  await db.batch([
    db.update(admins).set({ passwordHash: await hash(next) }).where(eq(admins.id, me.id)),
    db.delete(sessions).where(and(eq(sessions.adminId, me.id), ne(sessions.tokenHash, tokenHash(token)))),
  ]);
}
