import { getDb } from "@/lib/db";
import { cleanBatchName, createBatch } from "@/lib/server/admin-data";
import { batchesChanged } from "@/lib/server/cache";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  let body: { name?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const name = cleanBatchName(body.name);
  if (!name) return fail("Enter a batch name.");
  const res = await createBatch(await getDb(), name);
  if (!("error" in res)) batchesChanged();
  return "error" in res ? fail(res.error, 409) : json(res, 201);
}
