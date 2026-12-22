/** Student-side data access: open batches, name check, and saving a submission. */
import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { DB } from "../db";
import { batches, responses, submissions } from "../db/schema";
import { resolveLevel, settingsForBatch } from "../form/levels";
import { inferDepartment } from "../departments";
import { isLevelId, LEVEL_IDS, type BatchLists, type LevelId } from "../form/types";
import { nameKey, normaliseName, validateAnswers } from "../form/validate";
import { getSettings } from "./settings";

export type OpenBatch = { id: number; name: string; department: string; levels: LevelId[]; lists: BatchLists | null };

/** Keeps known levels only, in course order (Initial → Final). */
export function cleanLevels(v: unknown): LevelId[] {
  const list = Array.isArray(v) ? v : [];
  return LEVEL_IDS.filter((l) => list.includes(l));
}

export async function openBatches(db: DB): Promise<OpenBatch[]> {
  const rows = await db
    .select({ id: batches.id, name: batches.name, levels: batches.openLevels, lists: batches.lists, department: batches.department })
    .from(batches)
    .orderBy(asc(batches.name));
  return rows
    .map((r) => ({ ...r, department: r.department ?? inferDepartment(r.name), levels: cleanLevels(r.levels) }))
    .filter((r) => r.levels.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export async function findOpenBatch(db: DB, id: unknown): Promise<OpenBatch | null> {
  if (typeof id !== "number" || !Number.isInteger(id)) return null;
  const [b] = await db
    .select({ id: batches.id, name: batches.name, levels: batches.openLevels, lists: batches.lists, department: batches.department })
    .from(batches)
    .where(eq(batches.id, id));
  if (!b) return null;
  const levels = cleanLevels(b.levels);
  return levels.length ? { ...b, department: b.department ?? inferDepartment(b.name), levels } : null;
}

/** Which of the batch's open levels this student has already submitted. */
export async function submittedLevels(db: DB, batchId: number, key: string): Promise<LevelId[]> {
  const rows = await db
    .select({ level: submissions.level })
    .from(submissions)
    .where(and(eq(submissions.batchId, batchId), eq(submissions.nameKey, key)));
  return cleanLevels(rows.map((r) => r.level));
}

export function checkName(raw: unknown): { name: string; key: string } | { error: string } {
  const name = typeof raw === "string" ? normaliseName(raw).slice(0, 80) : "";
  // The name is required: staff use it to follow up on what the student raises.
  if (!name) return { error: "Your name is required. Please enter your full name." };
  if ((name.match(/\p{L}/gu) ?? []).length < 3) return { error: "Please enter your full name (at least 3 letters)." };
  return { name, key: nameKey(name) };
}

export async function alreadySubmitted(db: DB, batchId: number, level: LevelId, key: string): Promise<boolean> {
  const [row] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.batchId, batchId), eq(submissions.level, level), eq(submissions.nameKey, key)));
  return !!row;
}

export type SubmitResult =
  | { ok: true }
  | { ok: false; status: number; error: string; errors?: Record<string, string> };

export async function submitFeedback(
  db: DB,
  input: { batchId: unknown; level: unknown; name: unknown; answers: unknown; named?: unknown },
  date: string,
): Promise<SubmitResult> {
  const batch = await findOpenBatch(db, input.batchId);
  if (!batch) return { ok: false, status: 409, error: "This batch is not taking feedback right now." };
  if (!isLevelId(input.level) || !batch.levels.includes(input.level)) {
    return { ok: false, status: 409, error: "This level is no longer open for your batch. Please reload the page." };
  }
  const levelId = input.level;
  const who = checkName(input.name);
  if ("error" in who) return { ok: false, status: 400, error: who.error };

  const settings = settingsForBatch(await getSettings(db), batch.lists);
  const level = resolveLevel(levelId, settings, batch.department);
  if (!level.sections.length) return { ok: false, status: 409, error: "This level is no longer open for your batch." };
  const { answers, errors } = validateAnswers(level, input.answers, settings);
  if (Object.keys(errors).length) {
    return { ok: false, status: 400, error: "Some answers are missing.", errors };
  }

  // The form sends `named` only when it told the student that their name is saved with the answers.
  // A page opened before that change still promises anonymity, so its answers are saved without a name.
  const studentName = input.named === true ? who.name : null;

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(submissions)
        .values({ batchId: batch.id, level: levelId, studentName: who.name, nameKey: who.key, submittedOn: date });
      await tx.insert(responses).values({ id: randomUUID(), batchId: batch.id, level: levelId, studentName, answers, submittedOn: date });
    });
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") {
      return { ok: false, status: 409, error: "Feedback under this name has already been submitted for this level." };
    }
    throw err;
  }
  return { ok: true };
}
