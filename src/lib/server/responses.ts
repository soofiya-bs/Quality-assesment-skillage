import { and, count, desc, eq } from 'drizzle-orm';
import { db, schema } from '../db';
import { FormError } from '../form/clean';
import { allReportColumns, answersOf } from './forms';
import { scheduleWorkbook } from './workbook-file';

const { responses, answers, batches } = schema;
const PAGE = 50;

const summary = { id: responses.id, batch: batches.name, batchKey: responses.batchKey, level: responses.levelName, levelId: responses.levelId,
  date: responses.feedbackDate, submittedAt: responses.submittedAt };

export async function listResponses(f: { batch: string; level: string; page: number }) {
  const where = and(f.batch ? eq(responses.batchKey, f.batch) : undefined, f.level ? eq(responses.levelId, f.level) : undefined);
  const page = Math.max(1, Math.floor(f.page));
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(responses).where(where),
    db.select(summary).from(responses).innerJoin(batches, eq(batches.key, responses.batchKey)).where(where)
      .orderBy(desc(responses.submittedAt)).limit(PAGE).offset((page - 1) * PAGE),
  ]);
  return { total, page, pages: Math.max(1, Math.ceil(total / PAGE)), rows };
}

/** One response with its questions, grouped by section in form order. */
export async function getResponse(id: string) {
  const [row] = await db.select(summary).from(responses).innerJoin(batches, eq(batches.key, responses.batchKey)).where(eq(responses.id, id));
  if (!row) throw new FormError('This response no longer exists.');
  const values = (await answersOf([id])).get(id)!;
  const sections: { title: string; questions: { text: string; answers: { label: string; value: string }[] }[] }[] = [];
  for (const c of await allReportColumns()) {
    const v = values.get(c.key);
    if (v == null) continue;
    let s = sections.find((x) => x.title === c.section);
    if (!s) sections.push((s = { title: c.section, questions: [] }));
    let q = s.questions.find((x) => x.text === c.question);
    if (!q) s.questions.push((q = { text: c.question, answers: [] }));
    q.answers.push({ label: c.label, value: c.date ? String(v).split('-').reverse().join('/') : String(v) });
  }
  return { ...row, sections };
}

export async function deleteResponse(id: string) {
  await db.batch([db.delete(answers).where(eq(answers.responseId, id)), db.delete(responses).where(eq(responses.id, id))]);
  scheduleWorkbook();
}
