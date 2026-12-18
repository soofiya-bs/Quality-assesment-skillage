import { getDb } from "@/lib/db";
import { levelNames, resolveLevel, settingsForBatch } from "@/lib/form/levels";
import { isLevelId } from "@/lib/form/types";
import { cachedOpenBatch, cachedSettings } from "@/lib/server/cache";
import { checkName, submittedLevels } from "@/lib/server/feedback";
import { fail, json, readJson, sameOrigin } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * Step 2 of the student flow.
 * Without `level`: checks the name and lists the batch's open levels (and which are already done).
 * With `level`: sends that level's form.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin.", 403);
  let body: { batchId?: unknown; name?: unknown; level?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const batch = await cachedOpenBatch(body.batchId);
  if (!batch) return fail("This batch is not taking feedback right now. Please reload the page.", 409);
  const who = checkName(body.name);
  if ("error" in who) return fail(who.error);
  const done = await submittedLevels(await getDb(), batch.id, who.key);

  if (body.level === undefined) {
    const all = settingsForBatch(await cachedSettings(), batch.lists);
    const names = levelNames(all);
    // A level with no questions for this batch's department is not offered.
    const levels = batch.levels
      .filter((id) => resolveLevel(id, all, batch.department).sections.length > 0)
      .map((id) => ({ id, short: names.find((n) => n.id === id)!.short, done: done.includes(id) }));
    if (!levels.length) return fail("This batch is not taking feedback right now. Please check with your coordinator.", 409);
    if (levels.every((l) => l.done)) {
      return fail("You have already submitted feedback for every open level. Thank you!", 409, { already: true });
    }
    return json({ batch: { id: batch.id, name: batch.name }, name: who.name, levels });
  }

  if (!isLevelId(body.level) || !batch.levels.includes(body.level)) {
    return fail("This level is no longer open for your batch. Please reload the page.", 409);
  }
  if (done.includes(body.level)) {
    return fail("Feedback under this name has already been submitted for this level. Thank you!", 409, { already: true });
  }
  const { forms: _forms, ...settings } = settingsForBatch(await cachedSettings(), batch.lists);
  const level = resolveLevel(body.level, { ...settings, forms: _forms }, batch.department);
  if (!level.sections.length) return fail("This level is no longer open for your batch. Please reload the page.", 409);
  return json({ batch: { id: batch.id, name: batch.name }, name: who.name, level, settings });
}
