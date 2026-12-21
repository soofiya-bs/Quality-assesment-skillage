/**
 * Checks and cleans one submission against a level. Used in the browser (to
 * show what is missing) and on the server (which trusts nothing it receives).
 */
import { allQuestions, gridColumns } from "./levels";
import type { Answers, FormSettings, ResolvedLevel, ResolvedQuestion } from "./types";

export const OTHER_SUFFIX = "__other";
export const NAME_SUFFIX = "__name";
export const SKIP = "skip";
const TEXT_MAX = 4000;
const SHORT_MAX = 200;

export type Result = { answers: Answers; errors: Record<string, string> };

export function isVisible(q: ResolvedQuestion, answers: Answers): boolean {
  if (!q.showIf) return true;
  const v = answers[q.showIf.q];
  if (q.showIf.equals !== undefined) return v === q.showIf.equals;
  if (q.showIf.notEquals !== undefined) return typeof v === "string" && v !== q.showIf.notEquals;
  return true;
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "";
}

function isScore(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

export function validateAnswers(level: ResolvedLevel, raw: unknown, settings: FormSettings): Result {
  const input: Answers = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Answers) : {};
  const answers: Answers = {};
  const errors: Record<string, string> = {};

  for (const q of allQuestions(level)) {
    // Read from what we have cleaned so far, so a hidden parent hides its children.
    if (!isVisible(q, answers)) continue;
    const v = input[q.id];

    switch (q.type) {
      case "single": {
        const valid = q.other ? [...q.options, q.other] : q.options;
        if (typeof v === "string" && valid.includes(v)) {
          answers[q.id] = v;
          if (q.other && v === q.other) {
            const o = str(input[q.id + OTHER_SUFFIX], SHORT_MAX);
            if (o) answers[q.id + OTHER_SUFFIX] = o;
            else errors[q.id] = "Please type your answer for “Other”.";
          }
        } else if (q.required) errors[q.id] = "Please choose an answer.";
        break;
      }

      case "multi": {
        const valid = q.other ? [...q.options, q.other] : q.options;
        let picked = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && valid.includes(x)))] : [];
        picked = valid.filter((o) => picked.includes(o)); // keep form order
        if (picked.length === 0) {
          if (q.required) errors[q.id] = "Please choose at least one.";
          break;
        }
        if (q.exclusive && picked.length > 1 && picked.some((p) => q.exclusive!.includes(p))) {
          errors[q.id] = `“${picked.find((p) => q.exclusive!.includes(p))}” can’t be combined with other answers.`;
        } else if (q.max && picked.length > q.max) {
          errors[q.id] = `Please choose up to ${q.max}.`;
        }
        answers[q.id] = picked;
        if (q.other && picked.includes(q.other)) {
          const o = str(input[q.id + OTHER_SUFFIX], SHORT_MAX);
          if (o) answers[q.id + OTHER_SUFFIX] = o;
          else errors[q.id] = "Please type your answer for “Other”.";
        }
        break;
      }

      case "grid": {
        const cols = gridColumns(q).length;
        const min = q.naLabel ? 0 : 1; // 0 = not applicable
        const obj = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
        const out: Record<string, number> = {};
        for (const row of q.rows) if (isScore(obj[row], min, cols)) out[row] = obj[row] as number;
        const missing = q.rows.filter((r) => out[r] === undefined);
        if (Object.keys(out).length) answers[q.id] = out;
        if (q.required && missing.length) errors[q.id] = `Please rate: ${missing.join(", ")}.`;

        if (q.nameField) {
          const name = str(input[q.id + NAME_SUFFIX], SHORT_MAX);
          let nameError = "";
          if (name && q.nameField.source === "faculty" && !settings.faculty.includes(name)) nameError = "Please choose a name from the list.";
          else if (name) answers[q.id + NAME_SUFFIX] = name;
          else if (q.nameField.required) nameError = `Please enter the ${q.nameField.label.toLowerCase()}.`;
          // Show both problems at once, so the student doesn't fix one and then meet the other.
          if (nameError) errors[q.id] = errors[q.id] ? `${errors[q.id]} ${nameError}` : nameError;
        }
        break;
      }

      case "matrix": {
        const obj = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
        const out: Record<string, Record<string, number> | typeof SKIP> = {};
        const incomplete: string[] = [];
        for (const row of q.rows) {
          const cell = obj[row];
          if (cell === SKIP && q.skipLabel) {
            out[row] = SKIP;
            continue;
          }
          const c = cell && typeof cell === "object" ? (cell as Record<string, unknown>) : {};
          const r: Record<string, number> = {};
          for (const col of q.columns) if (isScore(c[col], 1, 5)) r[col] = c[col] as number;
          const n = Object.keys(r).length;
          if (n) out[row] = r;
          if (n !== q.columns.length && (n > 0 || q.required)) incomplete.push(row);
        }
        if (Object.keys(out).length) answers[q.id] = out;
        const rated = Object.values(out).filter((x) => x !== SKIP).length;
        if (q.required && q.rowsFrom === "faculty" && q.skipLabel && rated === 0) {
          errors[q.id] = "Please choose the faculty who taught you and rate them.";
        } else if (incomplete.length) {
          errors[q.id] = q.skipLabel
            ? `Please finish rating, or mark “${q.skipLabel}”: ${incomplete.join(", ")}.`
            : `Please finish rating: ${incomplete.join(", ")}.`;
        } else if (q.required && rated === 0 && q.rows.length) {
          errors[q.id] = "Please rate at least one row.";
        }
        break;
      }

      case "text": {
        const t = str(v, q.maxLength ?? TEXT_MAX);
        // A real answer: at least 2 characters and a letter or digit, so "." or "-" doesn't count.
        const real = t.length >= 2 && /[\p{L}\p{N}]/u.test(t);
        if (real && q.minLength && t.length < q.minLength) {
          errors[q.id] = `Please write at least ${q.minLength} characters (you have ${t.length}).`;
        } else if (real) answers[q.id] = t;
        else if (q.required) errors[q.id] = t ? "Please write a little more." : "Please write an answer.";
        break;
      }

      case "names": {
        const list = Array.isArray(v) ? v.slice(0, q.count).map((x) => str(x, SHORT_MAX)) : [];
        const filled = list.filter(Boolean);
        if (q.source === "faculty" && filled.some((n) => !settings.faculty.includes(n))) {
          errors[q.id] = "Please choose names from the list.";
        } else if (new Set(filled.map((n) => n.toLowerCase())).size !== filled.length) {
          errors[q.id] = "Each name should appear only once.";
        }
        if (filled.length) answers[q.id] = filled;
        else if (q.required) errors[q.id] = "Please enter at least one name.";
        break;
      }

      case "pledge": {
        if (v === true) answers[q.id] = true;
        else if (q.required) errors[q.id] = "Please tick the box to continue.";
        break;
      }
    }
  }
  return { answers, errors };
}

/** Same rules as the server, for names typed by students. */
export function normaliseName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim();
}
export function nameKey(name: string): string {
  return normaliseName(name).toLowerCase();
}
