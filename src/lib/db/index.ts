import path from "node:path";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;
export { schema };

type Holder = { db?: Promise<DB>; close?: () => Promise<void> };
const g = globalThis as unknown as { __skillageDb?: Holder };
const holder: Holder = (g.__skillageDb ??= {});

/**
 * Hosted: DATABASE_URL (Neon/Supabase Postgres).
 * Local: an embedded Postgres (PGlite) in data/pg, or PGLITE_DIR ("memory://" in tests).
 */
async function open(): Promise<DB> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // prepare:false keeps it compatible with connection poolers (Neon/Supabase "pooled" URLs).
    // A small pool per server instance: Vercel runs several instances side by side, and the
    // Neon pooler fans them in, so a few connections each is plenty and stays inside free limits.
    // Timeouts stop a slow or sleeping database from holding a request open.
    const client = postgres(url, {
      prepare: false,
      max: Number(process.env.DB_POOL_MAX ?? 3),
      idle_timeout: 20,
      connect_timeout: 15,
      max_lifetime: 60 * 30,
    });
    holder.close = () => client.end();
    return drizzle(client, { schema });
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), "data", "pg");
  const client = new PGlite(dir);
  holder.close = () => client.close();
  return drizzle(client, { schema }) as unknown as DB;
}

export function getDb(): Promise<DB> {
  return (holder.db ??= open());
}

export async function closeDb() {
  if (holder.close) await holder.close();
  holder.db = undefined;
  holder.close = undefined;
}
