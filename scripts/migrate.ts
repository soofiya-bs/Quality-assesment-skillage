import { existsSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/libsql/migrator';

if (existsSync('.env')) process.loadEnvFile('.env');
const { DATABASE_URL, db, isLocalDb } = await import('../src/lib/db/index.ts');

if (isLocalDb) await db.run(sql`PRAGMA journal_mode = WAL`);
await migrate(db, { migrationsFolder: './drizzle' });
console.log(`Database ready (${isLocalDb ? DATABASE_URL.slice(5) : 'hosted'}).`);
