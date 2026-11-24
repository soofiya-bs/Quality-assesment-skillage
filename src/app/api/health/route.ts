import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { publicRoute } from '@/lib/server/api';

/** For the host's health check: the app runs and the database answers. */
export const dynamic = 'force-dynamic';
export const GET = publicRoute(async () => { await db.run(sql`SELECT 1`); return { ok: true }; });
