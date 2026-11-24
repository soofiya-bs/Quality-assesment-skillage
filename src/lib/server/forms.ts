import { and, asc, count, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { db, schema } from '../db';
import { cleanConfig } from '../form/clean';
import { DEFAULT_FACULTY, DEFAULT_LEVELS, DEFAULT_SETTINGS } from '../form/default-form';
import { batchKey, publicForm, reportColumns, slug, type ReportColumn } from '../form/logic';
import type { BatchCount, FormConfig, PublicForm } from '../form/types';

const { formVersions, batches, responses, answers } = schema;
type Stored = Omit<FormConfig, 'version' | 'batches'>;

const initial = (): Stored => ({
  settings: DEFAULT_SETTINGS, levels: DEFAULT_LEVELS,
  faculty: DEFAULT_FACULTY.map((name) => ({ key: slug(name), name, off: false })),
});

/**
 * The live form is read on every visit and submission, so it is kept in memory for a moment. Saving clears it at once;
 * the short life covers hosts that run several copies of the app.
 */
const FRESH = 2_000;
const memory = globalThis as unknown as { skillageForm?: { at: number; config: Promise<FormConfig>; form?: Promise<PublicForm> } };

function cached() {
  const m = memory.skillageForm;
  if (m && Date.now() - m.at < FRESH) return m;
  const next: NonNullable<typeof m> = { at: Date.now(), config: readConfig() };
  next.config.catch(() => { if (memory.skillageForm === next) memory.skillageForm = undefined; });
  return (memory.skillageForm = next);
}
export const getConfig = () => cached().config;

async function readConfig(): Promise<FormConfig> {
  let [row] = await db.select().from(formVersions).orderBy(desc(formVersions.version)).limit(1);
  if (!row) {
    await db.insert(formVersions).values({ version: 1, config: JSON.stringify(initial()), savedAt: new Date() }).onConflictDoNothing();
    [row] = await db.select().from(formVersions).orderBy(desc(formVersions.version)).limit(1);
  }
  const listed = await db.select().from(batches).where(eq(batches.listed, true)).orderBy(asc(batches.position));
  return { ...(JSON.parse(row.config) as Stored), version: row.version, batches: listed.map((b) => ({ name: b.name, open: b.open })) };
}

export function getPublicForm(): Promise<PublicForm> {
  const m = cached();
  return (m.form ??= m.config.then(readPublicForm));
}

async function readPublicForm(config: FormConfig): Promise<PublicForm> {
  const known = config.batches.length ? [] : await db.select({ name: batches.name }).from(batches).orderBy(asc(batches.name));
  return publicForm(config, known.map((b) => b.name));
}

export class ConflictError extends Error {}

/** Saves an edited form as a new version. Fails if someone else saved since `baseVersion`. */
export async function saveConfig(raw: unknown, baseVersion: number, savedBy: string): Promise<FormConfig> {
  const { batches: list, ...stored } = cleanConfig(raw);
  const latest = await db.select({ v: formVersions.version }).from(formVersions).orderBy(desc(formVersions.version)).limit(1);
  const conflict = () => new ConflictError('Someone else saved changes after you opened this page. Reload to get them, then make your changes again.');
  if (latest[0]?.v !== baseVersion) throw conflict();

  const keys = list.map((b) => batchKey(b.name));
  const used = db.select({ k: responses.batchKey }).from(responses);
  const upserts = list.map((b, position) => db.insert(batches).values({ key: keys[position], name: b.name, listed: true, open: b.open, position })
    .onConflictDoUpdate({ target: batches.key, set: { name: b.name, listed: true, open: b.open, position } }));
  try {
    // One transaction. The version number is the primary key, so two saves at once cannot both succeed.
    await db.batch([
      db.insert(formVersions).values({ version: baseVersion + 1, config: JSON.stringify(stored), savedAt: new Date(), savedBy }),
      db.update(batches).set({ listed: false }),
      ...upserts,
      db.delete(batches).where(and(eq(batches.listed, false), notInArray(batches.key, used))),
    ]);
  } catch (e) {
    const now = await db.select({ v: formVersions.version }).from(formVersions).orderBy(desc(formVersions.version)).limit(1);
    if (now[0]?.v !== baseVersion) throw conflict();
    throw e;
  }
  memory.skillageForm = undefined;
  return getConfig();
}

export async function batchCounts(): Promise<BatchCount[]> {
  const rows = await db.select({ key: batches.key, name: batches.name, level: responses.levelName, n: count() })
    .from(responses).innerJoin(batches, eq(batches.key, responses.batchKey))
    .groupBy(batches.key, batches.name, responses.levelName).orderBy(asc(batches.name));
  const out = new Map<string, BatchCount>();
  for (const r of rows) {
    const b = out.get(r.key) ?? { key: r.key, name: r.name, total: 0, byLevel: {} };
    b.total += r.n; b.byLevel[r.level] = r.n;
    out.set(r.key, b);
  }
  return [...out.values()];
}

/**
 * Headings for every stored answer: the live form first, then questions since removed or hidden, described by the
 * newest saved version that still had them.
 */
export async function allReportColumns(): Promise<ReportColumn[]> {
  const columns = reportColumns(await getConfig());
  const known = new Set(columns.map((c) => c.key));
  const stored = await db.selectDistinct({ k: answers.columnKey }).from(answers);
  const missing = new Set(stored.map((s) => s.k).filter((k) => !known.has(k)));
  if (!missing.size) return columns;
  const versions = await db.select({ config: formVersions.config }).from(formVersions).orderBy(desc(formVersions.version));
  for (const v of versions) {
    // Hidden faculty are still listed in the version, so show everyone when looking for a heading.
    const old = JSON.parse(v.config) as Stored;
    for (const c of reportColumns({ ...old, faculty: old.faculty.map((f) => ({ ...f, off: false })) })) {
      if (missing.delete(c.key)) columns.push(c);
    }
    if (!missing.size) break;
  }
  return columns;
}

/** Answers of the given responses, as responseId -> columnKey -> value. */
export async function answersOf(ids: string[]): Promise<Map<string, Map<string, string | number>>> {
  const out = new Map(ids.map((id) => [id, new Map<string, string | number>()]));
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await db.select().from(answers).where(inArray(answers.responseId, ids.slice(i, i + 200)));
    for (const a of rows) out.get(a.responseId)!.set(a.columnKey, a.rating ?? a.value);
  }
  return out;
}
