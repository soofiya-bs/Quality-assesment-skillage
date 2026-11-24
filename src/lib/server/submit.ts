import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../db';
import { NA, batchKey, cleanBatch, isDate, levelQuestions, matches, partColumns, resolveLevels, validateQuestion } from '../form/logic';
import type { Answers } from '../form/types';
import { getConfig } from './forms';
import { scheduleWorkbook } from './workbook-file';

const { batches, responses } = schema;

const Submission = z.object({
  version: z.number().int(),
  id: z.string().regex(/^[\w-]{8,64}$/),
  batch: z.string().max(200),
  level: z.string().max(60),
  date: z.string().refine(isDate, 'Choose the feedback date.'),
  answers: z.record(z.string().max(200), z.union([z.string().max(20000), z.array(z.string().max(5000)).max(41)])),
});

export type SubmitResult = { ok: true; batch: string } | { ok: false; error: string; stale?: boolean; fields?: Record<string, string> };

export async function submitFeedback(body: unknown): Promise<SubmitResult> {
  const parsed = Submission.safeParse(body);
  if (!parsed.success) return { ok: false, error: 'This response could not be read.' };
  const s = parsed.data, config = await getConfig();
  // stale: the admin changed the form after this student opened it, so the page should load the new one.
  const stale = s.version !== config.version;
  const refuse = (error: string, fields?: Record<string, string>): SubmitResult => ({ ok: false, error, stale, fields });

  if (!config.settings.open) return refuse(config.settings.closedMessage || 'This form is closed.');
  const level = resolveLevels(config).find((l) => l.id === s.level);
  if (!level || level.closed) return refuse('This feedback level is not open.');
  let name = cleanBatch(s.batch);
  const key = batchKey(name);
  if (!key) return refuse('Enter your batch name.');
  if (config.batches.length) {
    const b = config.batches.find((x) => x.open && batchKey(x.name) === key);
    if (!b) return refuse(`Batch “${name}” is not open for feedback.`);
    name = b.name;
  }

  const given = s.answers as Answers, rows: [key: string, value: string, rating: number | null][] = [];
  for (const q of levelQuestions(level)) {
    if (q.off) continue;
    const errors = validateQuestion(q, given);
    if (Object.keys(errors).length) return refuse('Some answers are missing.', errors);
    const na = q.naWhen && matches(q.naWhen, given);
    for (const p of q.parts) for (const c of partColumns(q, p)) {
      const v = given[c.key];
      const value = na ? NA : Array.isArray(v) ? v.join('; ') : (v ?? '').trim();
      if (value) rows.push([c.key, value, c.rating && /^[1-5]$/.test(value) ? Number(value) : null]);
    }
  }
  if (!rows.length) return refuse('Please answer at least one question.');

  // A retry after a dropped connection must not create or change a response.
  const [sent] = await db.select({ id: responses.id }).from(responses).where(eq(responses.id, s.id));
  if (sent) return { ok: true, batch: name };
  // One transaction. All answers travel as one JSON value, which is far faster than one insert per answer.
  await db.batch([
    db.insert(batches).values({ key, name, listed: false, open: true }).onConflictDoNothing(),
    db.insert(responses).values({ id: s.id, batchKey: key, levelId: level.id, levelName: level.name, formVersion: config.version,
      feedbackDate: s.date, submittedAt: new Date() }).onConflictDoNothing(),
    db.run(sql`INSERT OR IGNORE INTO answers (response_id, column_key, value, rating)
      SELECT ${s.id}, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]') FROM json_each(${JSON.stringify(rows)})`),
  ]);
  scheduleWorkbook();
  return { ok: true, batch: name };
}
