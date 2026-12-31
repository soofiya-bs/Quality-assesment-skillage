import { getDb } from "@/lib/db";
import { writeReport } from "@/lib/server/ai";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";
import { loadReport } from "@/lib/server/report";
import { aiFail, parseView } from "../shared";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Has the AI write the report's text sections. The figures always come from the app. */
export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  let body: { level?: unknown; batch?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const view = parseView(body);
  if (!view || view.level === "all" || !view.batchId) return fail("Choose a batch and a level.");
  try {
    const db = await getDb();
    const report = await loadReport(db, view.batchId, view.level);
    if (!report) return fail("Batch not found.", 404);
    return json({ narrative: await writeReport(db, report, view.level, view.batchId) });
  } catch (e) {
    return aiFail(e);
  }
}
