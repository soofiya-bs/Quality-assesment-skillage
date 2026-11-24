import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createClient } from '@libsql/client';
import { migrate } from 'drizzle-orm/libsql/migrator';

// A throwaway database, set before anything opens one.
process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), 'skillage-')), 'test.db').replaceAll('\\', '/')}`;
const { db, schema } = await import('../src/lib/db/index.ts');
await migrate(db, { migrationsFolder: './drizzle' });
const { getConfig, getPublicForm, saveConfig, batchCounts, allReportColumns, ConflictError } = await import('../src/lib/server/forms.ts');
const { submitFeedback } = await import('../src/lib/server/submit.ts');
const { workbookStream } = await import('../src/lib/server/workbook.ts');
const { copyDatabase } = await import('../src/lib/server/backup.ts');
const ExcelJS = (await import('exceljs')).default;
async function buildWorkbook() {
  const chunks: Buffer[] = [];
  for await (const c of workbookStream()) chunks.push(c as Buffer);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.concat(chunks) as never);
  return wb;
}
const { getResponse, listResponses, deleteResponse } = await import('../src/lib/server/responses.ts');
const { cleanConfig } = await import('../src/lib/form/clean.ts');
const L = await import('../src/lib/form/logic.ts');
const { DEFAULT_LEVELS } = await import('../src/lib/form/default-form.ts');
import type { Answers, FormConfig, Level, PublicForm } from '../src/lib/form/types.ts';

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** A valid answer to every question. */
function fill(level: Level, text = 'Good'): Answers {
  const a: Answers = {};
  for (const q of L.levelQuestions(level)) for (const p of q.parts) for (const c of L.partColumns(q, p)) {
    a[c.key] = p.type === 'single' ? p.options![0] : p.type === 'multi' ? [p.options![0]] : p.type === 'matrix' ? p.scale!.at(-1)! : p.type === 'grid' || c.rating ? '4'
      : p.type === 'check' ? 'Agreed' : p.type === 'date' ? '2026-11-24' : text;
  }
  return a;
}
let n = 0;
const submission = (form: PublicForm, levelId: string, batch: string, more = {}) =>
  ({ version: form.version, id: `test-response-${++n}`, batch, level: levelId, date: '2026-11-24', answers: fill(form.levels.find((l) => l.id === levelId)!), ...more });

test('the starting form has all 68 questions of the PDF', async () => {
  const count = (l: Level) => [l.name, L.levelQuestions(l).length, L.levelQuestions(l).flatMap(L.questionColumns).length];
  assert.deepEqual(L.resolveLevels(await getConfig()).map(count), [['Initial Level', 14, 40], ['Progress Level', 21, 143], ['Development Level', 16, 98], ['Final Level', 17, 33]]);
  const keys = (await allReportColumns()).map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('the starting form survives its own checks unchanged', async () => {
  const c = await getConfig(), cleaned = cleanConfig(copy(c));
  const strip = (l: Level[]) => l.map((x) => ({ ...x, closed: !!x.closed }));
  assert.deepEqual(copy(cleaned.levels), copy(strip(c.levels)));
});

test('every level can be submitted, and each batch gets its own sheet', async () => {
  const form = await getPublicForm();
  for (const l of form.levels) assert.deepEqual(await submitFeedback(submission(form, l.id, 'BA-01')), { ok: true, batch: 'BA-01' });
  assert.equal((await submitFeedback(submission(form, 'F', 'ba 01'))).ok, true); // same batch
  assert.equal((await submitFeedback(submission(form, 'F', 'HM/02'))).ok, true);
  assert.deepEqual((await batchCounts()).map((b) => [b.name, b.total]), [['BA-01', 5], ['HM-02', 1]]);
  const wb = await buildWorkbook();
  assert.deepEqual(wb.worksheets.map((w) => [w.name, w.rowCount]), [['BA-01', 8], ['HM-02', 4]]);
  const filled = (r: number) => { let k = 0; wb.worksheets[0].getRow(r).eachCell((c) => { if (c.value !== null) k++; }); return k; };
  assert.deepEqual([4, 5, 6, 7].map(filled), [40, 143, 98, 33].map((x) => x + 5)); // answers + 4 details + level mark
});

test('a retried submission is stored once and not changed', async () => {
  const form = await getPublicForm(), s = submission(form, 'F', 'RETRY');
  await submitFeedback(s);
  await submitFeedback({ ...s, answers: fill(form.levels[3], 'Changed') });
  assert.equal((await batchCounts()).find((b) => b.name === 'RETRY')!.total, 1);
  assert.ok(!JSON.stringify(await getResponse(s.id)).includes('Changed'));
});

test('text that looks like a formula stays text', async () => {
  const form = await getPublicForm(), s = submission(form, 'F', 'FORMULA');
  s.answers = fill(form.levels[3], '=HYPERLINK("x")');
  await submitFeedback(s);
  const ws = (await buildWorkbook()).getWorksheet('FORMULA')!;
  let found = 0;
  ws.eachRow((r) => r.eachCell((c) => { assert.equal(c.formula, undefined); if (c.value === '=HYPERLINK("x")') found++; }));
  assert.ok(found > 5);
});

test('bad submissions are refused', async () => {
  const form = await getPublicForm();
  const refused = async (change: (s: ReturnType<typeof submission>) => void) => { const s = submission(form, 'F', 'X'); change(s); const r = await submitFeedback(s); assert.equal(r.ok, false); };
  await refused((s) => { delete s.answers['F.all.2.choice']; });
  await refused((s) => { s.answers['F.all.2.choice'] = 'Maybe'; });
  await refused((s) => { s.answers['F.qua.1.rate.seating-arrangements'] = '6'; });
  await refused((s) => { s.answers['F.int.1.choices'] = ['Sales Intern', 'Not attended']; });
  await refused((s) => { s.answers['F.let.12.text'] = ['a'] as never; });
  await refused((s) => { s.batch = " '// "; });
  await refused((s) => { s.date = '2026-02-31'; });
  await refused((s) => { s.level = 'nope'; });
  for (const junk of [null, 1, 'x', [], {}, { answers: 5 }]) assert.equal((await submitFeedback(junk)).ok, false);
});

test('skipped questions are stored as N/A', async () => {
  const form = await getPublicForm(), s = submission(form, 'I', 'SKIP');
  s.answers['I.lab.1.choice'] = 'No';
  for (const k of Object.keys(s.answers)) if (/^I\.lab\.[23]/.test(k)) delete s.answers[k];
  assert.equal((await submitFeedback(s)).ok, true);
  const lab = (await getResponse(s.id)).sections.find((x) => x.title === 'Life Lab Programme')!;
  assert.ok(lab.questions.slice(1).every((q) => q.answers.every((a) => a.value === 'N/A')));
});

test('admin edits reach students, keep old answers, and cannot be overwritten by a stale page', async () => {
  const c = copy(await getConfig()) as FormConfig, before = await getPublicForm();
  c.faculty[0].name = 'Sajeer Ahmed Sir';
  c.faculty[1].off = true;
  c.batches = [{ name: 'BA-01', open: true }, { name: 'OLD', open: false }];
  c.levels[0].sections[1].questions[0].parts[0].options = ['Yes', 'Not yet'];
  c.levels[0].sections[1].questions[1].naWhen!.is = 'Not yet';
  c.levels[3].sections[0].questions[1].off = true;
  c.levels[3].sections[0].questions.push({ id: 'library', n: '5', text: 'How was the library?', parts: [{ k: 'p1', type: 'text' }] });
  const saved = await saveConfig(c, c.version, 'a@b.c');
  assert.equal(saved.version, c.version + 1);
  await assert.rejects(saveConfig(c, c.version, 'a@b.c'), ConflictError);
  assert.equal(saved.levels[0].sections[1].questions[1].naWhen!.is, 'Not yet');
  assert.equal(saved.levels[0].sections[1].questions[2].naWhen, undefined); // its option no longer exists

  const after = await getPublicForm();
  assert.deepEqual(after.batches, ['BA-01']);
  assert.ok(after.faculty.includes('Sajeer Ahmed Sir') && !after.faculty.includes('Luthufulla Sir'));
  const stale = await submitFeedback(submission(before, 'F', 'BA-01'));
  assert.ok(!stale.ok && stale.stale && stale.fields?.['library.p1']);
  assert.equal((await submitFeedback(submission(after, 'F', 'OLD'))).ok, false);
  assert.equal((await submitFeedback(submission(after, 'F', 'HM-02'))).ok, false);
  assert.equal((await submitFeedback(submission(after, 'F', 'ba_01'))).ok, true);

  const heads = await allReportColumns(), has = (k: string) => heads.find((h) => h.key === k);
  assert.match(has('P.fac.4.grid.sajeer-sir.teaching')!.label, /Sajeer Ahmed Sir/);
  assert.ok(has('P.fac.4.grid.luthufulla-sir.teaching') && has('F.qua.2.text') && has('library.p1')); // hidden ones keep headings
  assert.ok((await batchCounts()).some((b) => b.name === 'HM-02')); // unlisted batch keeps its responses
});

test('invalid edits are refused with a reason', async () => {
  const c = await getConfig();
  const refuse = (re: RegExp, change: (x: FormConfig) => void) => { const x = copy(c); change(x); assert.throws(() => cleanConfig(x), re); };
  refuse(/appears twice/, (x) => { x.faculty[1].name = x.faculty[0].name; });
  refuse(/cannot be empty/, (x) => { x.levels[0].sections[0].questions[0].text = ' '; });
  refuse(/at least two/, (x) => { x.levels[0].sections[0].questions[0].parts[0].options = ['one']; });
  refuse(/at least one level/, (x) => { x.levels = []; });
  refuse(/internal ID/, (x) => { x.levels[0].id = '<b>'; });
  refuse(/Batch/, (x) => { x.batches.push({ name: 'ba 01', open: true }); });
  for (const junk of [null, 5, [], {}, { levels: 'x' }]) assert.throws(() => cleanConfig(junk));
});

test('closing the form or a level stops submissions', async () => {
  let c = copy(await getConfig());
  c.levels[0].closed = true;
  c = await saveConfig(c, c.version, 'a@b.c');
  const form = await getPublicForm();
  assert.ok(!form.levels.some((l) => l.id === 'I'));
  c = copy(c); c.settings.open = false; c.settings.closedMessage = 'Closed now';
  await saveConfig(c, c.version, 'a@b.c');
  const r = await submitFeedback(submission(form, 'F', 'BA-01'));
  assert.ok(!r.ok && r.error === 'Closed now');
});

test('responses can be listed, filtered and deleted', async () => {
  const all = await listResponses({ batch: '', level: '', page: 1 });
  const some = await listResponses({ batch: 'ba 01', level: 'F', page: 1 });
  assert.ok(some.total > 0 && some.total < all.total && some.rows.every((r) => r.batch === 'BA-01' && r.levelId === 'F'));
  await deleteResponse(some.rows[0].id);
  assert.equal((await listResponses({ batch: '', level: '', page: 1 })).total, all.total - 1);
  await assert.rejects(getResponse(some.rows[0].id), /no longer exists/);
});

test('a backup is a complete, usable copy without sign-in sessions', async () => {
  await db.insert(schema.admins).values({ id: 'a', email: 'a@b.c', name: 'A', passwordHash: 'x:y', createdAt: new Date() });
  await db.insert(schema.sessions).values({ tokenHash: 't', adminId: 'a', expiresAt: new Date() });
  const file = join(mkdtempSync(join(tmpdir(), 'skillage-')), 'backup.db');
  await copyDatabase(file);
  const copyDb = createClient({ url: `file:${file.replaceAll('\\', '/')}` });
  const n = async (t: string) => Number((await copyDb.execute(`select count(*) n from ${t}`)).rows[0].n);
  assert.equal(await n('responses'), (await listResponses({ batch: '', level: '', page: 1 })).total);
  assert.equal(await n('admins'), 1);
  assert.equal(await n('sessions'), 0);
  copyDb.close();
});

test('every question id and answer key is unique', () => {
  const keys = DEFAULT_LEVELS.flatMap((l) => L.levelQuestions(l)).flatMap((q) => q.parts.map((p) => `${q.id}.${p.k}`));
  assert.equal(new Set(keys).size, keys.length);
});
