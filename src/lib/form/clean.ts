import { FIVE, NA, batchKey, cleanBatch, isNumeric, levelQuestions } from './logic';
import type { Condition, FormConfig, Item, Part, Question } from './types';

export class FormError extends Error {}
const fail = (m: string): never => { throw new FormError(m); };

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});

function str(v: unknown, max: number, what?: string): string {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (what && !s) fail(`${what} cannot be empty.`);
  if (s.length > max) fail(`${what ?? 'A text'} is too long (${max} characters at most).`);
  return s;
}
function list(v: unknown, max: number, what: string): unknown[] {
  if (!Array.isArray(v)) return fail(`${what} is missing.`);
  if (v.length > max) fail(`${what}: ${max} at most.`);
  return v;
}
function unique(values: string[], what: string): string[] {
  const seen = new Set<string>();
  for (const v of values) {
    const k = v.toLowerCase();
    if (seen.has(k)) fail(`${what} “${v}” appears twice.`);
    seen.add(k);
  }
  return values;
}
function id(v: unknown): string {
  return typeof v === 'string' && /^[A-Za-z0-9][\w.-]{0,59}$/.test(v) ? v : fail('Invalid internal ID.');
}
function items(v: unknown, what: string): Item[] {
  const out = list(v, 60, what).map((r) => ({ key: id(obj(r).key), label: str(obj(r).label, 120, what) }));
  if (!out.length) fail(`${what}: add at least one.`);
  unique(out.map((r) => r.label), what);
  unique(out.map((r) => r.key), what);
  return out;
}
function words(v: unknown, what: string): string[] {
  const out = unique(list(v, 40, what).map((o) => str(o, 200, what)), what);
  if (out.length < 2) fail(`${what}: add at least two.`);
  if (out.includes(NA)) fail(`“${NA}” is reserved.`);
  return out;
}
const int = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || min));
const condition = (v: unknown): Condition | undefined => (v ? { key: String(obj(v).key), is: String(obj(v).is) } : undefined);

function cleanPart(raw: unknown, where: string): Part {
  const p = obj(raw), type = p.type as Part['type'];
  const o: Part = { k: id(p.k), type };
  const label = str(p.label, 600); if (label) o.label = label;
  const hint = str(p.hint, 200); if (hint) o.hint = hint;
  if (p.suggest) o.suggest = true;
  if (p.script) o.script = true;
  switch (type) {
    case 'single': case 'multi': {
      o.options = words(p.options, `${where} option`);
      const other = str(p.other, 60).replace(/:/g, '');
      if (other) { if (o.options.includes(other)) fail(`${where}: “${other}” appears twice.`); o.other = other; }
      if (type === 'single' && p.scaleStyle && o.options.length === 5) o.scaleStyle = true;
      if (type === 'multi' && Number(p.maxChoices) > 0) o.maxChoices = int(p.maxChoices, 1, 40);
      if (type === 'multi' && o.options.includes(p.exclusive as string)) o.exclusive = p.exclusive as string;
      break;
    }
    case 'matrix': case 'grid': {
      if (p.rowsFrom === 'faculty') o.rowsFrom = 'faculty'; else o.rows = items(p.rows, `${where} row`);
      if (type === 'matrix') {
        const scale = list(p.scale, 10, `${where} scale`) as string[];
        o.scale = isNumeric(scale) ? [...FIVE] : words(scale, `${where} scale`);
      } else o.cols = items(p.cols, `${where} column`);
      const rowNa = str(p.rowNa, 40); if (rowNa) o.rowNa = rowNa;
      o.label ||= o.rowsFrom ? 'Faculty Name' : 'Aspects';
      break;
    }
    case 'list': case 'subjects':
      o.count = int(p.count, 1, 15);
      o.label ||= type === 'list' ? 'Name' : 'Subjects';
      break;
    case 'text':
      o.lines = int(p.lines || 3, 2, 20);
      o.maxLength = int(p.maxLength || 5000, 100, 20000);
      break;
    case 'check':
      if (!o.label) fail(`${where}: write the statement to tick.`);
      break;
    case 'short': case 'date': break;
    default: fail(`${where}: unknown answer type.`);
  }
  const when = condition(p.optionalWhen); if (when) o.optionalWhen = when;
  return o;
}

function cleanQuestion(raw: unknown, place: string): Question {
  const q = obj(raw), n = str(q.n, 6), where = place + (n ? ` › Q${n}` : '');
  const o: Question = { id: id(q.id), text: str(q.text, 1000, `${where} question text`), parts: [] };
  if (n) o.n = n;
  const hint = str(q.hint, 300); if (hint) o.hint = hint;
  if (q.off) o.off = true;
  if (q.optional) o.optional = true;
  if (q.naOk) o.naOk = true;
  const when = condition(q.naWhen); if (when) o.naWhen = when;
  o.parts = list(q.parts, 8, `${where} answer fields`).map((p) => cleanPart(p, where));
  if (!o.parts.length) fail(`${where}: add an answer field.`);
  unique(o.parts.map((p) => p.k), `${where} answer ID`);
  return o;
}

/** Checks an edited form and keeps only known properties, so a bad edit can never break the student page. */
export function cleanConfig(raw: unknown): Omit<FormConfig, 'version'> {
  const input = obj(raw);
  const levels = list(input.levels, 10, 'Levels').map((r) => {
    const l = obj(r), name = str(l.name, 60, 'Level name');
    return {
      id: id(l.id), name, blurb: str(l.blurb, 160), closed: !!l.closed,
      color: /^#[0-9a-f]{6}$/i.test(String(l.color)) ? String(l.color) : '#e8eaed',
      sections: list(l.sections, 30, `${name} sections`).map((x) => {
        const s = obj(x), title = str(s.title, 120, `${name} section title`);
        return { title, questions: list(s.questions, 60, `${title} questions`).map((q) => cleanQuestion(q, `${name} › ${title}`)) };
      }),
    };
  });
  if (!levels.length) fail('Keep at least one level.');
  unique(levels.map((l) => l.id), 'Level ID');
  unique(levels.map((l) => l.name), 'Level');
  unique(levels.flatMap((l) => levelQuestions(l).map((q) => q.id)), 'Question ID');

  // Drop rules that point at a deleted or hidden question, or a removed option.
  for (const l of levels) {
    const options = new Map<string, string[]>();
    for (const q of levelQuestions(l)) if (!q.off) for (const p of q.parts) if (p.options) options.set(`${q.id}.${p.k}`, p.options);
    const ok = (c: Condition) => options.get(c.key)?.includes(c.is);
    for (const q of levelQuestions(l)) {
      if (q.naWhen && !ok(q.naWhen)) delete q.naWhen;
      for (const p of q.parts) if (p.optionalWhen && !ok(p.optionalWhen)) delete p.optionalWhen;
    }
  }

  const faculty = list(input.faculty, 80, 'Faculty').map((f) => ({ key: id(obj(f).key), name: str(obj(f).name, 80, 'Faculty name'), off: !!obj(f).off }));
  unique(faculty.map((f) => f.name), 'Faculty');
  unique(faculty.map((f) => f.key), 'Faculty ID');

  const batches = list(input.batches, 150, 'Batches').map((b) => ({ name: cleanBatch(obj(b).name), open: !!obj(b).open }));
  if (batches.some((b) => !batchKey(b.name))) fail('A batch name is empty.');
  unique(batches.map((b) => batchKey(b.name)), 'Batch');

  const s = obj(input.settings);
  return {
    settings: { title: str(s.title, 80, 'Form title'), intro: str(s.intro, 500), open: s.open !== false, closedMessage: str(s.closedMessage, 300) },
    faculty, batches, levels,
  };
}
