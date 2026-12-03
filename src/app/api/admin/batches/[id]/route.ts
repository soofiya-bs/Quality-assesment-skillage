import { getDb } from "@/lib/db";
import { isLevelId, type LevelId } from "@/lib/form/types";
import { cleanDepartment } from "@/lib/departments";
import { cleanBatchName, deleteBatch, updateBatch } from "@/lib/server/admin-data";
import { batchesChanged } from "@/lib/server/cache";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  const id = Number((await ctx.params).id);
  let body: { name?: unknown; openLevels?: unknown; department?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const patch: { name?: string; openLevels?: LevelId[]; department?: string } = {};
  if (body.name !== undefined) {
    const name = cleanBatchName(body.name);
    if (!name) return fail("Enter a batch name.");
    patch.name = name;
  }
  if (body.department !== undefined) {
    const d = cleanDepartment(body.department);
    if (!d) return fail("Enter a department name.");
    patch.department = d;
  }
  if (body.openLevels !== undefined) {
    if (!Array.isArray(body.openLevels) || !body.openLevels.every(isLevelId)) return fail("Unknown level.");
    patch.openLevels = body.openLevels;
  }
  const res = await updateBatch(await getDb(), id, patch);
  if (!("error" in res)) batchesChanged();
  return "error" in res ? fail(res.error, 409) : json(res);
}

export async function DELETE(req: Request, ctx: Ctx) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  const res = await deleteBatch(await getDb(), Number((await ctx.params).id));
  if (!("error" in res)) batchesChanged();
  return "error" in res ? fail(res.error, 409) : json(res);
}
