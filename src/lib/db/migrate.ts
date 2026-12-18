import path from "node:path";
import { count, eq, isNull, like } from "drizzle-orm";
import { getDb } from "./index";
import { admins, batches, settings } from "./schema";
import { inferDepartment, RENAMED_DEPARTMENTS } from "../departments";
import type { Level } from "../form/types";
import { DEFAULT_FACULTY, DEFAULT_SUBJECTS } from "../form/levels";
import { hashPassword } from "../password";

/** Applies migrations, then seeds default settings and the admin account (if none). */
export async function migrateDb(opts: { adminEmail?: string; adminPassword?: string; log?: (m: string) => void } = {}) {
  const log = opts.log ?? (() => {});
  const db = await getDb();
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (process.env.DATABASE_URL?.trim()) {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db, { migrationsFolder });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as never, { migrationsFolder });
  }
  log("Database is up to date.");

  await db
    .insert(settings)
    .values([
      { key: "faculty", value: DEFAULT_FACULTY },
      { key: "subjects", value: DEFAULT_SUBJECTS },
    ])
    .onConflictDoNothing();

  // Batches created before departments existed: fill in from the name.
  for (const b of await db.select().from(batches).where(isNull(batches.department))) {
    await db.update(batches).set({ department: inferDepartment(b.name) }).where(eq(batches.id, b.id));
  }

  // Renamed departments: update batches, and questions limited to a department.
  for (const [from, to] of Object.entries(RENAMED_DEPARTMENTS)) {
    const moved = await db.update(batches).set({ department: to }).where(eq(batches.department, from)).returning({ id: batches.id });
    if (moved.length) log(`Department “${from}” renamed to “${to}” for ${moved.length} batch(es).`);
  }
  for (const row of await db.select().from(settings).where(like(settings.key, "form:%"))) {
    const level = row.value as Level;
    let changed = false;
    for (const q of [...(level.sections ?? []).flatMap((s) => s.questions), ...(level.retired ?? [])]) {
      if (!q.departments) continue;
      const next = q.departments.map((d) => RENAMED_DEPARTMENTS[d] ?? d);
      if (next.some((d, i) => d !== q.departments![i])) {
        q.departments = [...new Set(next)];
        changed = true;
      }
    }
    if (changed) await db.update(settings).set({ value: level }).where(eq(settings.key, row.key));
  }

  const [{ n }] = await db.select({ n: count() }).from(admins);
  if (n === 0) {
    const email = opts.adminEmail?.trim().toLowerCase();
    const password = opts.adminPassword ?? "";
    if (!email || password.length < 10) {
      log("No admin account yet: set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters), then run this again.");
      return;
    }
    await db.insert(admins).values({ email, passwordHash: await hashPassword(password) });
    log(`Admin account created for ${email}.`);
  }
}
