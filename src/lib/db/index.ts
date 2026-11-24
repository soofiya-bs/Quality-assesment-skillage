import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';

export const DATABASE_URL = process.env.DATABASE_URL || 'file:./data/skillage.db';
/** A database file on this computer, as opposed to one hosted online. */
export const isLocalDb = DATABASE_URL.startsWith('file:');

type Db = LibSQLDatabase<typeof schema>;
const store = globalThis as unknown as { skillageDb?: Db };

function open(): Db {
  if (isLocalDb) mkdirSync(dirname(DATABASE_URL.slice(5)), { recursive: true });
  return drizzle(createClient({ url: DATABASE_URL, authToken: process.env.DATABASE_AUTH_TOKEN }), { schema });
}

/** Opened on first use (not at build time) and kept for the life of the server. */
export const db = new Proxy({} as Db, {
  get(_, key) {
    store.skillageDb ??= open();
    const v = store.skillageDb[key as keyof Db];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(store.skillageDb) : v;
  },
});

export { schema };
