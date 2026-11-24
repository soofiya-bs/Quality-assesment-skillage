import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { sql } from 'drizzle-orm';
import { DATABASE_URL, db, isLocalDb } from '../db';

const KEEP = 30; // daily copies
const folder = () => join(dirname(DATABASE_URL.slice(5)), 'backups');

/** Writes a consistent copy of the database while the app keeps running. Sign-in sessions are left out. */
export function copyDatabase(file: string): Promise<void> {
  return (queue = queue.catch(() => {}).then(() => copyNow(file)));
}
let queue: Promise<void> = Promise.resolve(); // one copy at a time

async function copyNow(file: string) {
  await rm(file, { force: true });
  await db.run(sql`VACUUM INTO ${file}`);
  // Detaching releases the file at once, so it can be renamed or deleted on Windows too.
  await db.run(sql`ATTACH DATABASE ${file} AS copy`);
  try {
    await db.run(sql`DELETE FROM copy.sessions`);
    await db.run(sql`DELETE FROM copy.login_attempts`);
  } finally { await db.run(sql`DETACH DATABASE copy`); }
}

async function daily() {
  const dir = folder(), name = `skillage-${new Date().toISOString().slice(0, 10)}.db`;
  await mkdir(dir, { recursive: true });
  const files = (await readdir(dir)).filter((f) => /^skillage-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  if (!files.includes(name)) {
    const temp = join(dir, 'new.tmp');
    await copyDatabase(temp);
    await rename(temp, join(dir, name));
    files.push(name);
  }
  for (const old of files.slice(0, -KEEP)) await rm(join(dir, old), { force: true });
}

/** Once a day, checked hourly. Hosted (Turso) databases have their own backups. */
export function startBackups() {
  if (!isLocalDb) return;
  const run = () => daily().catch((e) => console.error(`Backup failed: ${(e as Error).message}`));
  setTimeout(run, 15_000).unref();
  setInterval(run, 3600_000).unref();
}
