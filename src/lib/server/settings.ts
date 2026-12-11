import type { DB } from "../db";
import { batches, settings } from "../db/schema";
import { DEFAULT_ACTIVITIES, DEFAULT_FACULTY, DEFAULT_FINAL_ACTIVITIES, DEFAULT_SUBJECTS } from "../form/levels";
import type { BatchLists, FormSettings, Level, LevelId } from "../form/types";
import { BATCH_LIST_KEYS, LEVEL_IDS } from "../form/types";
import { eq } from "drizzle-orm";
import { inferDepartment } from "../departments";
import { mergeSettings, settingsForBatch } from "../form/levels";

function strings(v: unknown, fallback: string[]): string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : fallback;
}

export async function getSettings(db: DB): Promise<FormSettings> {
  const rows = await db.select().from(settings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    faculty: strings(map.get("faculty"), DEFAULT_FACULTY),
    subjects: strings(map.get("subjects"), DEFAULT_SUBJECTS),
    activities: strings(map.get("activities"), DEFAULT_ACTIVITIES),
    finalActivities: strings(map.get("finalActivities"), DEFAULT_FINAL_ACTIVITIES),
    forms: storedForms(map),
  };
}

const formKey = (id: LevelId) => `form:${id}`;

function storedForms(map: Map<string, unknown>): Partial<Record<LevelId, Level>> {
  const out: Partial<Record<LevelId, Level>> = {};
  for (const id of LEVEL_IDS) {
    const v = map.get(formKey(id)) as Level | undefined;
    if (v && Array.isArray(v.sections) && v.id === id) out[id] = v;
  }
  return out;
}

/** Stores the admin's version of a level's questions. */
export async function saveForm(db: DB, level: Level) {
  const key = formKey(level.id);
  await db.insert(settings).values({ key, value: level }).onConflictDoUpdate({ target: settings.key, set: { value: level } });
}

/** Back to the paper form for this level. */
export async function resetForm(db: DB, id: LevelId) {
  await db.delete(settings).where(eq(settings.key, formKey(id)));
}

/** Trims, drops blanks and duplicates (case-insensitive), keeps order. */
export function cleanList(v: unknown, max = 60): string[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== "string") return null;
    const s = x.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out.length && out.length <= max ? out : null;
}

export async function saveSetting(db: DB, key: keyof FormSettings, value: string[]) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

/**
 * Lists and questions for an admin view: one batch's lists and its department's questions, or
 * (all batches) every entry any batch uses and every question.
 */
export async function viewSettings(db: DB, batchId?: number): Promise<{ settings: FormSettings; department: string | null }> {
  const defaults = await getSettings(db);
  const rows = await db.select({ id: batches.id, name: batches.name, lists: batches.lists, department: batches.department }).from(batches);
  if (batchId) {
    const b = rows.find((r) => r.id === batchId);
    return { settings: settingsForBatch(defaults, b?.lists), department: b ? b.department ?? inferDepartment(b.name) : null };
  }
  return { settings: mergeSettings(defaults, rows.map((r) => r.lists)), department: null };
}

/**
 * Checks a batch's lists from the admin. `null` for a list means "use the default again".
 * Returns the cleaned lists, or an error message.
 */
export function cleanBatchLists(v: unknown, current: BatchLists | null): BatchLists | string {
  if (!v || typeof v !== "object" || Array.isArray(v)) return "Bad lists.";
  const out: BatchLists = { ...(current ?? {}) };
  for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
    if (!(BATCH_LIST_KEYS as readonly string[]).includes(k)) return "Unknown list.";
    const key = k as keyof BatchLists;
    if (list === null) {
      delete out[key];
      continue;
    }
    const clean = cleanList(list);
    if (!clean) return "A list needs at least one entry (and at most 60).";
    out[key] = clean;
  }
  return out;
}
