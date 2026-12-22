/**
 * Turns the admin's edited form into a level that is safe to store. The server never
 * stores what the browser sends as-is: each question starts from the stored or paper
 * version of itself (or from a fixed template, for a new question) and only the fields
 * the editor offers are copied across.
 */
import { FACULTY_MATRIX_COLUMNS, gridColumns, optionLabel } from "./levels";
import { isRowSource, type GridQ, type Level, type MatrixQ, type MultiQ, type Question, type SingleQ, type TextQ } from "./types";

export const MAX_QUESTIONS = 200;
export const MAX_MIN_LENGTH = 2000;
export const RATING_OPTIONS = ["Very Poor", "Poor", "Neutral", "Good", "Excellent"];

/** Question kinds the admin can add. */
export const NEW_KINDS = [
  { kind: "text", label: "Written answer" },
  { kind: "single", label: "One choice" },
  { kind: "multi", label: "Several choices" },
  { kind: "rating", label: "Rating (Very Poor → Excellent)" },
  { kind: "grid", label: "Rating table (rows rated 1–5)" },
  { kind: "facultyRating", label: "Rate faculty (students choose who)" },
  { kind: "facultyPick", label: "Choose faculty names" },
] as const;
export type NewKind = (typeof NEW_KINDS)[number]["kind"];

const NEW_ID = /^c_[a-z0-9]{4,24}$/;

export function newQuestion(kind: NewKind, id: string): Question {
  const base = { id, no: "1", label: "", required: true };
  switch (kind) {
    case "text":
      return { ...base, type: "text", lines: 4 };
    case "single":
      return { ...base, type: "single", options: ["Yes", "No"] };
    case "multi":
      return { ...base, type: "multi", options: ["Option 1", "Option 2"] };
    case "rating":
      return { ...base, type: "single", options: RATING_OPTIONS, scores: [1, 2, 3, 4, 5], display: "scale" };
    case "grid":
      return { ...base, type: "grid", rowHeader: "Item", rows: ["Item 1", "Item 2"] };
    case "facultyRating":
      return { ...base, type: "matrix", rowHeader: "Faculty", rows: "faculty", columns: FACULTY_MATRIX_COLUMNS, skipLabel: "Has not taught me" };
    case "facultyPick":
      return { ...base, type: "names", count: 1, source: "faculty" };
  }
}

/** Answer choices the admin may add, remove and rename. For a rating scale only the wording can change (`optionLabels`). */
export function optionsEditable(q: Question): q is SingleQ | MultiQ {
  return (q.type === "single" && !q.scores) || q.type === "multi";
}

/** Rows the admin may change here (rows that come from a Settings list are edited there). */
export function rowsEditable(q: Question): q is (GridQ | MatrixQ) & { rows: string[] } {
  return (q.type === "grid" || q.type === "matrix") && Array.isArray(q.rows);
}

/** "Comes from the Activities list in Settings", for questions whose rows or options are a list. */
export function listSource(q: Question): string | null {
  const src = q.type === "grid" || q.type === "matrix" ? (typeof q.rows === "string" ? q.rows : null) : "optionsFrom" in q ? q.optionsFrom ?? null : null;
  return src;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max) : "");

function list(v: unknown, max = 60): string[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    const s = text(x, 120);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out.length && out.length <= max ? out : null;
}

function departments(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = [...new Set(v.map((x) => text(x, 80)).filter(Boolean))].slice(0, 20);
  return out.length ? out : undefined;
}

/** New wording for a fixed number of labels: null if any is blank, repeated or missing. */
function labels(v: unknown, count: number): string[] | null {
  const l = list(v);
  return l && Array.isArray(v) && v.length === count && l.length === count ? l : null;
}

function wholeNumber(v: unknown, max: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= max ? v : null;
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);

/** Applies the editable fields of `raw` to a copy of `base`. Returns an error message on bad input. */
function applyEdits(base: Question, raw: Raw): Question | string {
  const q = structuredClone(base) as Question;
  const label = text(raw.label, 1000);
  if (!label) return "Every question needs a question text.";
  q.label = label;
  const hint = text(raw.hint, 500);
  if (hint) q.hint = hint;
  else delete q.hint;

  const required = raw.required === true;
  q.required = required;

  const deps = departments(raw.departments);
  if (deps) q.departments = deps;
  else delete q.departments;

  if (q.type === "text") {
    const n = raw.minLength;
    const max = (q as TextQ).maxLength ?? 4000;
    if (n === undefined || n === null || n === 0 || n === "") delete q.minLength;
    else if (typeof n === "number" && Number.isInteger(n) && n > 0 && n <= Math.min(MAX_MIN_LENGTH, max)) q.minLength = n;
    else return `Minimum characters must be a whole number from 1 to ${Math.min(MAX_MIN_LENGTH, max)}.`;
  }

  // Choices or rows can come from a list (Faculty, Subjects…) or be typed for this question.
  if (optionsEditable(q)) {
    if (isRowSource(raw.optionsFrom)) q.optionsFrom = raw.optionsFrom;
    else if (raw.optionsFrom === null || raw.optionsFrom === "") delete q.optionsFrom;
  }
  if ((q.type === "grid" || q.type === "matrix") && isRowSource(raw.rows)) q.rows = raw.rows;
  if (optionsEditable(q) && raw.options !== undefined && !q.optionsFrom) {
    const opts = list(raw.options);
    if (!opts) return `“${label.slice(0, 60)}” needs at least one answer choice.`;
    q.options = opts;
    if (q.type === "multi") {
      if (q.exclusive) q.exclusive = q.exclusive.filter((x) => opts.includes(x));
      if (!q.exclusive?.length) delete q.exclusive;
      if (q.max && q.max > opts.length) q.max = opts.length;
    }
  }
  if ((q.type === "grid" || q.type === "matrix") && Array.isArray(raw.rows)) {
    const rows = list(raw.rows);
    if (!rows) return `“${label.slice(0, 60)}” needs at least one row.`;
    q.rows = rows;
  }
  return applyDetails(q, raw, `“${label.slice(0, 60)}”`);
}

/** The settings that belong to one type of question. The editor sends the whole question, so a missing on/off setting means off. */
function applyDetails(q: Question, raw: Raw, name: string): Question | string {
  const sent = (k: string) => k in raw;

  if ((q.type === "single" && !q.scores) || q.type === "multi") {
    const other = text(raw.other, 60);
    if (other && q.options.some((o) => o.toLowerCase() === other.toLowerCase())) return `${name}: “${other}” is already one of the choices.`;
    if (other) q.other = other;
    else delete q.other;
  }
  if (q.type === "multi") {
    if (raw.max === undefined || raw.max === null) delete q.max;
    else {
      const max = wholeNumber(raw.max, 60);
      if (!max) return `${name}: the most choices allowed must be 1 or more.`;
      q.max = max;
    }
  }
  if (q.type === "single" && q.scores && Array.isArray(raw.choices)) {
    const err = applyChoices(q, raw.choices, name);
    if (err) return err;
  } else if (q.type === "single" && q.scores && Array.isArray(raw.optionLabels)) {
    const l = labels(raw.optionLabels, q.options.length);
    if (!l) return `${name}: every choice needs its own wording.`;
    if (l.some((x, i) => x !== q.options[i])) q.optionLabels = l;
    else delete q.optionLabels;
  }
  if (q.type === "grid") {
    if (Array.isArray(raw.columns)) {
      const l = labels(raw.columns, gridColumns(q).length);
      if (!l) return `${name}: every score needs its own label.`;
      if (q.columns || l.some((x, i) => x !== String(i + 1))) q.columns = l;
    }
    const na = text(raw.naLabel, 60);
    if (na) q.naLabel = na;
    else delete q.naLabel;
    if (isObj(raw.nameField)) {
      const label = text(raw.nameField.label, 80);
      if (!label) return `${name}: the name box needs a label.`;
      q.nameField = { label, required: q.required, ...(raw.nameField.source === "faculty" ? { source: "faculty" as const } : {}) };
    } else delete q.nameField;
  }
  if (q.type === "matrix") {
    if (sent("columns")) {
      const cols = list(raw.columns, 12);
      if (!cols) return `${name} needs 1 to 12 things to rate.`;
      q.columns = cols;
    }
    const skip = text(raw.skipLabel, 60);
    if (skip) q.skipLabel = skip;
    else delete q.skipLabel;
  }
  if (q.type === "names") {
    if (sent("count")) {
      const n = wholeNumber(raw.count, 10);
      if (!n) return `${name}: the number of names must be 1 to 10.`;
      q.count = n;
    }
    if (raw.source === "faculty") q.source = "faculty";
    else delete q.source;
  }
  if (q.type === "pledge" && sent("text")) {
    const t = text(raw.text, 2000);
    if (!t) return `${name} needs the text students agree to.`;
    q.text = t;
  }

  if (isObj(raw.showIf) && typeof raw.showIf.q === "string") {
    const not = typeof raw.showIf.notEquals === "string";
    const want = text(not ? raw.showIf.notEquals : raw.showIf.equals, 200);
    if (!want) return `${name}: choose the answer it follows.`;
    q.showIf = { q: raw.showIf.q, ...(not ? { notEquals: want } : { equals: want }) };
  } else delete q.showIf;
  return q;
}

export const MAX_SCORE = 10;
export type Choice = { value?: string; label: string; score: number | null };

/**
 * The choices of a rating question: wording, order, score, and which ones are shown. A choice
 * keeps its stored value when it is renamed, so earlier answers and their scores stay right.
 * A removed choice is kept out of sight (`retiredChoices`) for the answers already given to it.
 */
function applyChoices(q: SingleQ, raw: unknown[], name: string): string | null {
  const known = new Map<string, number | null>(q.options.map((o, i) => [o, q.scores?.[i] ?? null]));
  for (const c of q.retiredChoices ?? []) if (!known.has(c.value)) known.set(c.value, c.score);
  const options: string[] = [];
  const labels: string[] = [];
  const scores: (number | null)[] = [];
  const seen = new Set<string>();
  for (const c of raw) {
    if (!isObj(c)) return "Bad choice.";
    const label = text(c.label, 120);
    if (!label) return `${name}: every choice needs its wording.`;
    const value = typeof c.value === "string" && known.has(c.value) ? c.value : label;
    if (seen.has(value.toLowerCase()) || seen.has(label.toLowerCase())) return `${name}: “${label}” appears twice.`;
    seen.add(value.toLowerCase());
    seen.add(label.toLowerCase());
    const score = c.score === null ? null : typeof c.score === "number" && Number.isInteger(c.score) && c.score >= 0 && c.score <= MAX_SCORE ? c.score : NaN;
    if (Number.isNaN(score)) return `${name}: a score must be a whole number from 0 to ${MAX_SCORE}, or “not counted”.`;
    options.push(value);
    labels.push(label);
    scores.push(score);
  }
  if (options.length < 2 || options.length > 15) return `${name} needs 2 to 15 choices.`;
  if (!scores.some((s) => s !== null && s > 0)) return `${name}: at least one choice needs a score above 0.`;
  const before = new Map((q.retiredChoices ?? []).map((c) => [c.value, c]));
  q.options.forEach((o, i) => before.set(o, { value: o, label: optionLabel(q, o), score: q.scores?.[i] ?? null }));
  const retired = [...before.values()].filter((c) => !options.includes(c.value));
  q.options = options;
  q.scores = scores;
  if (labels.some((l, i) => l !== options[i])) q.optionLabels = labels;
  else delete q.optionLabels;
  if (retired.length) q.retiredChoices = retired;
  else delete q.retiredChoices;
  return null;
}

/** A follow-up must come after the question it depends on, or its answer would be lost. */
function checkFollowUps(questions: Question[]): string | null {
  for (const [i, q] of questions.entries()) {
    if (!q.showIf) continue;
    const at = questions.findIndex((x) => x.id === q.showIf!.q);
    const parent = questions[at];
    if (!parent || parent.type !== "single") {
      delete q.showIf; // the question it followed is gone: show it to everyone
      continue;
    }
    if (at >= i) return `“${q.label.slice(0, 60)}” is a follow-up, so it must come after “${parent.label.slice(0, 60)}”.`;
  }
  return null;
}

/**
 * Builds the level to store from the editor's sections. `current` is the level as stored now
 * and `paper` the original paper form; existing questions are looked up in both, so a question
 * deleted earlier can never be brought back with edited internals.
 */
export function buildLevel(raw: unknown, current: Level, paper: Level): Level | string {
  if (!isObj(raw) || !Array.isArray(raw.sections)) return "Bad form.";
  if (raw.sections.length < 1 || raw.sections.length > 30) return "A level needs 1 to 30 sections.";
  const known = new Map<string, Question>();
  for (const l of [paper, current]) for (const s of l.sections) for (const q of s.questions) known.set(q.id, q);

  const seen = new Set<string>();
  const sections: Level["sections"] = [];
  let total = 0;
  for (const rs of raw.sections) {
    if (!isObj(rs) || !Array.isArray(rs.questions)) return "Bad section.";
    const title = text(rs.title, 120);
    if (!title) return "Every section needs a title.";
    const questions: Question[] = [];
    for (const rq of rs.questions) {
      if (!isObj(rq) || typeof rq.id !== "string") return "Bad question.";
      if (seen.has(rq.id)) return "A question appears twice.";
      seen.add(rq.id);
      let base = known.get(rq.id);
      if (!base) {
        const kind = NEW_KINDS.find((k) => k.kind === rq.kind)?.kind;
        if (!NEW_ID.test(rq.id) || !kind) return "Bad new question.";
        base = newQuestion(kind, rq.id);
      }
      const q = applyEdits(base, rq);
      if (typeof q === "string") return q;
      questions.push(q);
    }
    total += questions.length;
    sections.push({ title, questions });
  }
  if (total === 0) return "A level needs at least one question.";
  const levelTitle = raw.title === undefined ? current.title : text(raw.title, 120);
  const short = raw.short === undefined ? current.short : text(raw.short, 40);
  if (!levelTitle || !short) return "The level needs a title and a short name.";
  if (total > MAX_QUESTIONS) return `A level can have at most ${MAX_QUESTIONS} questions.`;

  const order = checkFollowUps(sections.flatMap((s) => s.questions));
  if (order) return order;

  // Number the questions in each section again (follow-up and unnumbered questions stay unnumbered).
  for (const s of sections) {
    let n = 0;
    for (const q of s.questions) if (q.no) q.no = String(++n);
  }
  // Keep removed questions the admin added (paper questions can always be found in the paper form),
  // so answers already given to them still show in the analysis.
  const paperIds = new Set(paper.sections.flatMap((s) => s.questions.map((q) => q.id)));
  const retired = [...(current.retired ?? []), ...current.sections.flatMap((s) => s.questions)].filter(
    (q, i, all) => !seen.has(q.id) && !paperIds.has(q.id) && all.findIndex((x) => x.id === q.id) === i,
  );
  const out: Level = { ...current, title: levelTitle, short, sections };
  if (retired.length) out.retired = retired;
  else delete out.retired;
  return out;
}
