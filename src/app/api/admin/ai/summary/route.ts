import { getDb } from "@/lib/db";
import { buildDemo, buildScope, demoSummarise, savedSummary, summarise } from "@/lib/server/ai";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";
import { aiFail, parseView } from "../shared";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Returns the saved summary if the data hasn't changed; otherwise (or with refresh) writes a new one. */
export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  let body: { level?: unknown; batch?: unknown; refresh?: unknown; demo?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const view = parseView(body);
  if (!view) return fail("Unknown level.");
  try {
    const db = await getDb();
    if (body.demo === true) {
      const reply = await demoSummarise(db, await buildDemo(db, view.level));
      return json({ summary: { text: reply.text, createdAt: new Date().toISOString(), current: true }, source: reply.source });
    }
    const scope = await buildScope(db, view.level, view.batchId);
    const saved = await savedSummary(db, scope);
    if (saved?.current && body.refresh !== true) return json({ summary: saved, cached: true });
    return json({ summary: await summarise(db, scope), cached: false });
  } catch (e) {
    return aiFail(e);
  }
}
