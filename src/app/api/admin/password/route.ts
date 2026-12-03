import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { admins } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/password";
import { dropOtherSessions } from "@/lib/server/auth";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  let body: { current?: unknown; next?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  if (typeof body.current !== "string" || typeof body.next !== "string") return fail("Fill in both fields.");
  if (body.next.length < 10 || body.next.length > 200) return fail("The new password needs at least 10 characters.");
  const db = await getDb();
  const [row] = await db.select().from(admins).where(eq(admins.id, admin.id));
  if (!row || !(await verifyPassword(body.current, row.passwordHash))) return fail("Your current password is wrong.", 403);
  await db.update(admins).set({ passwordHash: await hashPassword(body.next) }).where(eq(admins.id, admin.id));
  await dropOtherSessions(admin.id);
  return json({ ok: true });
}
