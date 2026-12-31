import { getDb } from "@/lib/db";
import { cleanDetails } from "@/lib/report";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";
import { saveReportDetails } from "@/lib/server/report";

type Ctx = { params: Promise<{ id: string }> };

/** Saves a batch's student count and the "Prepared by" / "Submitted to" names. */
export async function PUT(req: Request, ctx: Ctx) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return fail("Batch not found.", 404);
  let body: unknown;
  try {
    body = await readJson(req, 10_000);
  } catch {
    return fail("Bad request.");
  }
  const details = cleanDetails(body);
  if (typeof details === "string") return fail(details);
  return (await saveReportDetails(await getDb(), id, details)) ? json({ ok: true, details }) : fail("Batch not found.", 404);
}
