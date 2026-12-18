/**
 * Turns the admin's edited form into a level that is safe to store. The server never
 * stores what the browser sends as-is: each question starts from the stored or paper
 * version of itself (or from a fixed template, for a new question) and only the fields
 * the editor offers are copied across.
 */
import type { GridQ, Level, MatrixQ, MultiQ, Question, SingleQ, TextQ } from "./types";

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
  }
}

/** Answer choices the admin may change. Rating scales stay fixed so their scores stay comparable. */
export function optionsEditable(q: Question): q is SingleQ | MultiQ {
  return (q.type === "single" && !q.optionsFrom && !q.scores) || (q.type === "multi" && !q.optionsFrom);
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
  if (q.type === "grid" && q.nameField) q.nameField = { ...q.nameField, required };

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

  if (optionsEditable(q) && raw.options !== undefined) {
    const opts = list(raw.options);
    if (!opts) return `“${label.slice(0, 60)}” needs at least one answer choice.`;
    q.options = opts;
    if (q.type === "multi") {
      if (q.exclusive) q.exclusive = q.exclusive.filter((x) => opts.includes(x));
      if (!q.exclusive?.length) delete q.exclusive;
      if (q.max && q.max > opts.length) q.max = opts.length;
    }
  }
  if (rowsEditable(q) && raw.rows !== undefined) {
    const rows = list(raw.rows);
    if (!rows) return `“${label.slice(0, 60)}” needs at least one row.`;
    q.rows = rows;
  }
  return q;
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
