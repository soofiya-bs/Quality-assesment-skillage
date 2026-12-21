import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { DB } from "../db";
import { batches, responses, submissions } from "../db/schema";
import { isLevelId, type Answers, type BatchLists, type LevelId } from "../form/types";
import { nameKey, normaliseName } from "../form/validate";
import { inferDepartment, OTHER_DEPARTMENT } from "../departments";
import { cleanLevels } from "./feedback";

export type BatchRow = {
  id: number;
  name: string;
  department: string;
  openLevels: LevelId[];
  lists: BatchLists | null;
  counts: Partial<Record<LevelId, number>>;
};

export async function listBatches(db: DB): Promise<BatchRow[]> {
  const rows = await db.select().from(batches).orderBy(asc(batches.name));
  const counts = await db
    .select({ batchId: responses.batchId, level: responses.level, n: count() })
    .from(responses)
    .groupBy(responses.batchId, responses.level);
  return rows.map((b) => {
    const c: Partial<Record<LevelId, number>> = {};
    for (const r of counts) if (r.batchId === b.id && isLevelId(r.level)) c[r.level] = r.n;
    return { id: b.id, name: b.name, department: b.department ?? inferDepartment(b.name), openLevels: cleanLevels(b.openLevels), lists: b.lists ?? null, counts: c };
  });
}

export function cleanBatchName(raw: unknown): string | null {
  const name = typeof raw === "string" ? normaliseName(raw).slice(0, 60) : "";
  return name.length ? name : null;
}

/** "BA-01", "ba 01" and "BA_01" are the same batch. */
export function batchKey(name: string): string {
  return nameKey(name).replace(/[\s_\-./]+/g, "");
}

export async function createBatch(db: DB, name: string): Promise<{ id: number } | { error: string }> {
  const [row] = await db
    .insert(batches)
    .values({ name, nameKey: batchKey(name), department: inferDepartment(name) })
    .onConflictDoNothing()
    .returning({ id: batches.id });
  return row ?? { error: `A batch called “${name}” already exists.` };
}

export async function updateBatch(
  db: DB,
  id: number,
  patch: { name?: string; openLevels?: LevelId[]; department?: string; lists?: BatchLists },
): Promise<{ ok: true } | { error: string }> {
  const set: Partial<typeof batches.$inferInsert> = {};
  if (patch.name !== undefined) {
    set.name = patch.name;
    set.nameKey = batchKey(patch.name);
  }
  if (patch.openLevels !== undefined) set.openLevels = cleanLevels(patch.openLevels);
  if (patch.department !== undefined) set.department = patch.department;
  if (patch.lists !== undefined) set.lists = Object.keys(patch.lists).length ? patch.lists : null;
  try {
    const res = await db.update(batches).set(set).where(eq(batches.id, id)).returning({ id: batches.id });
    return res.length ? { ok: true } : { error: "Batch not found." };
  } catch {
    return { error: "Another batch already has that name." };
  }
}

export async function deleteBatch(db: DB, id: number): Promise<{ ok: true } | { error: string }> {
  const [{ n }] = await db.select({ n: count() }).from(responses).where(eq(responses.batchId, id));
  const [{ m }] = await db.select({ m: count() }).from(submissions).where(eq(submissions.batchId, id));
  if (n + m > 0) {
    return { error: "This batch already has feedback, so it can’t be deleted. Close it instead." };
  }
  await db.delete(batches).where(eq(batches.id, id));
  return { ok: true };
}

export type CompletionRow = { id: number; name: string; submittedOn: string };

export async function completionList(db: DB, batchId: number, level: LevelId): Promise<CompletionRow[]> {
  return db
    .select({ id: submissions.id, name: submissions.studentName, submittedOn: submissions.submittedOn })
    .from(submissions)
    .where(and(eq(submissions.batchId, batchId), eq(submissions.level, level)))
    .orderBy(sql`lower(${submissions.studentName})`);
}

/** Lets a student submit again (e.g. a typo in the name). Their earlier answers stay. */
export async function deleteSubmission(db: DB, id: number) {
  await db.delete(submissions).where(eq(submissions.id, id));
}

export type ResponseRow = { id: string; batchId: number; batch: string; student: string | null; submittedOn: string; answers: Answers };

export async function listResponses(db: DB, level: LevelId, batchId?: number): Promise<ResponseRow[]> {
  const where = batchId ? and(eq(responses.level, level), eq(responses.batchId, batchId)) : eq(responses.level, level);
  const rows = await db
    .select({
      id: responses.id,
      batchId: responses.batchId,
      batch: batches.name,
      student: responses.studentName,
      submittedOn: responses.submittedOn,
      answers: responses.answers,
    })
    .from(responses)
    .innerJoin(batches, eq(batches.id, responses.batchId))
    .where(where)
    .orderBy(asc(batches.name), desc(responses.submittedOn), asc(responses.id));
  return rows.map((r) => ({ ...r, answers: (r.answers ?? {}) as Answers }));
}

export async function deleteResponse(db: DB, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db.delete(responses).where(eq(responses.id, id));
}

export type AllRow = {
  id: string;
  batch: string;
  department: string;
  level: LevelId;
  submittedOn: string;
  answers: Answers;
};

/** Every response of every level, with its batch and department (for the overall analysis). */
export async function listAllResponses(db: DB): Promise<AllRow[]> {
  const rows = await db
    .select({
      id: responses.id,
      batch: batches.name,
      department: batches.department,
      level: responses.level,
      submittedOn: responses.submittedOn,
      answers: responses.answers,
    })
    .from(responses)
    .innerJoin(batches, eq(batches.id, responses.batchId));
  return rows
    .filter((r): r is typeof r & { level: LevelId } => isLevelId(r.level))
    .map((r) => ({
      ...r,
      department: r.department ?? inferDepartment(r.batch) ?? OTHER_DEPARTMENT,
      answers: (r.answers ?? {}) as Answers,
    }));
}
