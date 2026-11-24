import type { Answers, Column, Condition, FormConfig, Level, Part, PublicForm, Question } from './types';

/** Form rules shared by the browser and the server. */

export const FIVE = ['1', '2', '3', '4', '5'];
export const NA = 'N/A';

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A batch name that is also a legal Excel sheet name. */
export function cleanBatch(name: unknown): string {
  return String(name ?? '').replace(/[\[\]:*?/\\]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 31).replace(/^[' ]+|[' ]+$/g, '');
}
/** "BA-01", "ba 01" and "BA_01" are the same batch. */
export const batchKey = (name: unknown) => cleanBatch(name).toLowerCase().replace(/[\s\-_.]+/g, ' ').trim();

export const isNumeric = (scale?: string[]) => !scale || scale[0] === '1';

/** Every stored value one answer field produces. */
export function partColumns(q: Question, p: Part): Column[] {
  const base = `${q.id}.${p.k}`;
  const rows = p.rows ?? [], cols = p.cols ?? [];
  const times = <T,>(n: number | undefined, f: (i: number) => T) => Array.from({ length: n ?? 1 }, (_, i) => f(i + 1));
  switch (p.type) {
    case 'matrix': return rows.map((r) => ({ key: `${base}.${r.key}`, label: r.label, rating: isNumeric(p.scale) }));
    case 'grid': return rows.flatMap((r) => cols.map((c) => ({ key: `${base}.${r.key}.${c.key}`, label: `${r.label} – ${c.label}`, rating: true })));
    case 'list': return times(p.count, (i) => ({ key: `${base}.${i}`, label: `${p.label ?? 'Name'} ${i}` }));
    case 'subjects': return times(p.count, (i) => [
      { key: `${base}.${i}.name`, label: `Subject ${i} name` },
      { key: `${base}.${i}.rating`, label: `Subject ${i} rating`, rating: true },
    ]).flat();
    default: return [{ key: base, label: p.label ?? '', date: p.type === 'date' }];
  }
}

export const questionColumns = (q: Question) => q.parts.flatMap((p) => partColumns(q, p));
export const levelQuestions = (l: Level) => l.sections.flatMap((s) => s.questions);

export function matches(c: Condition, answers: Answers): boolean {
  const v = answers[c.key];
  return Array.isArray(v) ? v.includes(c.is) : v === c.is;
}

export const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

const blank = (v: unknown) => v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');

/** Returns { columnKey: message } for everything missing or invalid in one question. */
export function validateQuestion(q: Question, answers: Answers): Record<string, string> {
  const errors: Record<string, string> = {};
  if (q.naWhen && matches(q.naWhen, answers)) return errors;
  if (q.naOk && questionColumns(q).every((c) => answers[c.key] === NA)) return errors;

  for (const p of q.parts) {
    const cols = partColumns(q, p);
    if (!cols.length) continue;
    const first = cols[0].key, v = answers[first];
    // Optional questions may be left empty, but anything filled in must still be valid.
    if (q.optional && cols.every((c) => blank(answers[c.key]))) continue;
    for (const c of cols) {
      const x = answers[c.key];
      if (x != null && typeof x !== 'string' && !(p.type === 'multi' && Array.isArray(x) && x.every((y) => typeof y === 'string'))) errors[c.key] = 'Invalid answer.';
      else if (String(x ?? '').length > (p.maxLength ?? 5000)) errors[c.key] = 'This answer is too long.';
    }
    if (cols.some((c) => errors[c.key])) continue;

    const checkChoice = (x: string) => {
      if (p.other && x.startsWith(`${p.other}:`)) return blank(x.slice(p.other.length + 1)) ? 'Please specify your other answer.' : '';
      return p.options?.includes(x) ? '' : 'Choose one of the options.';
    };
    switch (p.type) {
      case 'single': {
        const m = blank(v) ? 'Choose an answer.' : checkChoice(v as string);
        if (m) errors[first] = m;
        break;
      }
      case 'multi': {
        if (!Array.isArray(v) || !v.length) { errors[first] = 'Choose at least one answer.'; break; }
        for (const x of v) { const m = checkChoice(x); if (m) errors[first] = m; }
        if (new Set(v).size !== v.length) errors[first] = 'Choose each answer once.';
        if (p.maxChoices && v.length > p.maxChoices) errors[first] = `Choose no more than ${p.maxChoices}.`;
        if (p.exclusive && v.length > 1 && v.includes(p.exclusive)) errors[first] = `“${p.exclusive}” cannot be combined with other answers.`;
        break;
      }
      case 'matrix': case 'grid': {
        const scale = p.scale ?? FIVE;
        for (const c of cols) {
          const x = answers[c.key] as string;
          if (blank(x)) errors[c.key] = `Rate ${c.label}.`;
          else if (!scale.includes(x) && !(p.rowNa && x === NA)) errors[c.key] = 'Invalid rating.';
        }
        break;
      }
      case 'list':
        if (cols.every((c) => blank(answers[c.key]))) errors[first] = 'Enter at least one name.';
        break;
      case 'subjects': {
        let any = false;
        for (let i = 0; i < cols.length; i += 2) {
          const name = answers[cols[i].key], rate = answers[cols[i + 1].key] as string;
          if (!blank(name)) any = true;
          if (!blank(name) && blank(rate)) errors[cols[i + 1].key] = 'Rate this subject.';
          if (blank(name) && !blank(rate)) errors[cols[i].key] = 'Enter the subject name.';
          if (!blank(rate) && !FIVE.includes(rate)) errors[cols[i + 1].key] = 'Invalid rating.';
        }
        if (!any && !Object.keys(errors).length) errors[first] = 'Enter at least one subject and rate it.';
        break;
      }
      case 'check':
        if (v !== 'Agreed') errors[first] = 'Please tick this to continue.';
        break;
      case 'date':
        if (!isDate(v)) errors[first] = 'Choose a date.';
        break;
      default:
        if (blank(v) && !(p.optionalWhen && matches(p.optionalWhen, answers))) errors[first] = p.type === 'text' ? 'Write your answer.' : 'Fill this in.';
    }
  }
  return errors;
}

/** Levels with faculty tables filled in from the current faculty list. */
export function resolveLevels(config: Pick<FormConfig, 'levels' | 'faculty'>): Level[] {
  const faculty = config.faculty.filter((f) => !f.off).map((f) => ({ key: f.key, label: f.name }));
  return config.levels.map((l) => ({ ...l, sections: l.sections.map((s) => ({ ...s, questions: s.questions.map((q) => ({
    ...q, parts: q.parts.map((p) => (p.rowsFrom === 'faculty' ? { ...p, rows: faculty } : p)) })) })) }));
}

/** Open levels and visible questions only. */
export function publicForm(config: FormConfig, knownBatches: string[]): PublicForm {
  const levels = resolveLevels(config).filter((l) => !l.closed)
    .map((l) => ({ ...l, sections: l.sections.map((s) => ({ ...s, questions: s.questions.filter((q) => !q.off) })).filter((s) => s.questions.length) }))
    .filter((l) => l.sections.length);
  return {
    version: config.version, settings: config.settings, levels,
    faculty: config.faculty.filter((f) => !f.off).map((f) => f.name),
    restricted: config.batches.length > 0,
    batches: config.batches.length ? config.batches.filter((b) => b.open).map((b) => b.name) : knownBatches,
  };
}

export interface ReportColumn extends Column { level: string; levelId: string; section: string; question: string; color: string }

/** All answer columns of a form with their headings, for tables and Excel. */
export function reportColumns(config: Pick<FormConfig, 'levels' | 'faculty'>): ReportColumn[] {
  return resolveLevels(config).flatMap((l) => l.sections.flatMap((s) => s.questions.flatMap((q) => questionColumns(q).map((c) => ({
    ...c, level: l.name, levelId: l.id, section: s.title, color: l.color,
    question: (q.n ? `${q.n}. ` : '') + q.text })))));
}
