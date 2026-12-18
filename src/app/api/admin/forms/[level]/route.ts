import { getDb } from "@/lib/db";
import { buildLevel } from "@/lib/form/edit";
import { currentLevel, getLevel } from "@/lib/form/levels";
import { isLevelId } from "@/lib/form/types";
import { settingsChanged } from "@/lib/server/cache";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";
import { getSettings, resetForm, saveForm } from "@/lib/server/settings";

type Ctx = { params: Promise<{ level: string }> };

/** Saves the admin's version of a level's questions. */
export async function PUT(req: Request, ctx: Ctx) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  const id = (await ctx.params).level;
  if (!isLevelId(id)) return fail("Unknown level.", 404);
  let body: unknown;
  try {
    body = await readJson(req, 500_000);
  } catch {
    return fail("Bad request.");
  }
  const db = await getDb();
  const level = buildLevel(body, currentLevel(id, await getSettings(db)), getLevel(id));
  if (typeof level === "string") return fail(level);
  await saveForm(db, level);
  settingsChanged();
  return json({ ok: true });
}

/** Puts the level back to the paper form. */
export async function DELETE(req: Request, ctx: Ctx) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  const id = (await ctx.params).level;
  if (!isLevelId(id)) return fail("Unknown level.", 404);
  const db = await getDb();
  const paper = getLevel(id);
  const current = currentLevel(id, await getSettings(db));
  // Questions the admin added are kept as removed questions, so their answers stay in the analysis.
  const paperIds = new Set(paper.sections.flatMap((s) => s.questions.map((q) => q.id)));
  const added = [...current.sections.flatMap((s) => s.questions), ...(current.retired ?? [])].filter((q) => !paperIds.has(q.id));
  if (added.length) await saveForm(db, { ...paper, retired: added });
  else await resetForm(db, id);
  settingsChanged();
  return json({ ok: true });
}
