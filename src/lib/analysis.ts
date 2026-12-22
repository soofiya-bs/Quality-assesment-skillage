/**
 * Turns raw responses into (1) sheet columns and (2) an automatic analysis.
 * Pure functions: used by the admin page and by the Excel export alike.
 */
import { gridColumns, optionLabel, withRetiredChoices } from "./form/levels";
import type { Answers, ResolvedLevel, ResolvedQuestion } from "./form/types";
import { responseScore, scoringLookup } from "./overall";
import { NAME_SUFFIX, OTHER_SUFFIX, SKIP } from "./form/validate";

/** `student` is null for feedback given while the form was anonymous. It is never part of the analysis. */
export type Row = { id: string; batch: string; student?: string | null; submittedOn: string; answers: Answers };

type Grid = Extract<ResolvedQuestion, { type: "grid" }>;
type Matrix = Extract<ResolvedQuestion, { type: "matrix" }>;

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (n: number, of: number) => (of ? round((n / of) * 100, 1) : 0);

/** Current rows plus any older rows still present in answers (e.g. a renamed faculty member). */
function rowsFor(q: Grid | Matrix, data: Row[]): string[] {
  const rows = [...q.rows];
  for (const r of data) {
    const v = r.answers[q.id];
    if (v && typeof v === "object") for (const k of Object.keys(v)) if (!rows.includes(k)) rows.push(k);
  }
  return rows;
}

// ───────────────────────────── Sheet columns ─────────────────────────────

export type Column = { key: string; header: string; section: string; get: (a: Answers) => string | number | null };

/** With the text typed for "Other", also when the admin has since renamed or removed that choice. */
function singleText(q: Extract<ResolvedQuestion, { type: "single" }>, a: Answers): string | null {
  const v = a[q.id];
  if (typeof v !== "string") return null;
  const typed = a[q.id + OTHER_SUFFIX]; // only ever saved when "Other" was chosen
  return typeof typed === "string" ? `${v}: ${typed}` : optionLabel(q, v);
}

/**
 * Admin-edited lists, rows and choices can change after students have answered. Any
 * entry that appears in the answers but not in today's list is added at the end, so earlier
 * answers never drop out of the sheet or the analysis.
 */
export function withAnsweredLabels(level: ResolvedLevel, data: Row[]): ResolvedLevel {
  const extra = (have: string[], found: Iterable<string>) => {
    const add = [...new Set(found)].filter((x) => !have.includes(x));
    return add.length ? [...have, ...add] : have;
  };
  return {
    ...level,
    sections: level.sections.map((s) => ({
      ...s,
      questions: s.questions.map((q) => {
        if (q.type === "grid" || q.type === "matrix") {
          const keys = data.flatMap((r) => {
            const v = r.answers[q.id];
            return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : [];
          });
          const rows = extra(q.rows, keys);
          if (q.type === "matrix") {
            // Columns the admin has renamed or removed keep their earlier ratings too.
            const cols = data.flatMap((r) => {
              const v = r.answers[q.id];
              return v && typeof v === "object" ? Object.values(v).flatMap((c) => (c && typeof c === "object" ? Object.keys(c) : [])) : [];
            });
            return { ...q, rows, columns: extra(q.columns, cols) };
          }
          const named = !q.nameField && data.some((r) => r.answers[q.id + NAME_SUFFIX] !== undefined);
          return { ...q, rows, ...(named ? { nameField: { label: "Name" } } : {}) };
        }
        if (q.type === "single" && q.scores) {
          // Choices the admin removed keep their score for the answers already given.
          const full = withRetiredChoices(q);
          const missing = [...new Set(data.map((r) => r.answers[q.id]))].filter((v): v is string => typeof v === "string" && !full.options.includes(v));
          if (!missing.length) return full;
          return { ...full, options: [...full.options, ...missing], scores: [...full.scores!, ...missing.map(() => null)], optionLabels: [...full.options.map((o) => optionLabel(full, o)), ...missing] };
        }
        if ((q.type === "single" && !q.scores) || q.type === "multi") {
          const picked = data
            .flatMap((r) => (Array.isArray(r.answers[q.id]) ? (r.answers[q.id] as unknown[]) : [r.answers[q.id]]))
            .filter((x): x is string => typeof x === "string" && x !== q.other);
          return { ...q, options: extra(q.options, picked) };
        }
        return q;
      }),
    })),
  };
}

export function sheetColumns(levelIn: ResolvedLevel, data: Row[]): Column[] {
  const level = withAnsweredLabels(levelIn, data);
  const cols: Column[] = [];
  for (const s of level.sections) {
    for (const q of s.questions) {
      const head = (q.no ? `${q.no}. ` : "") + q.label;
      switch (q.type) {
        case "single":
          cols.push({ key: q.id, header: head, section: s.title, get: (a) => singleText(q, a) });
          break;
        case "multi":
          cols.push({
            key: q.id,
            header: head,
            section: s.title,
            get: (a) => {
              const v = a[q.id];
              if (!Array.isArray(v)) return null;
              const text = v.join("; ");
              const typed = a[q.id + OTHER_SUFFIX];
              return typeof typed === "string" ? `${text}: ${typed}` : text;
            },
          });
          break;
        case "grid": {
          const labels = gridColumns(q);
          if (q.nameField) {
            cols.push({
              key: q.id + NAME_SUFFIX,
              header: `${head} · ${q.nameField.label}`,
              section: s.title,
              get: (a) => (a[q.id + NAME_SUFFIX] as string) ?? null,
            });
          }
          for (const row of rowsFor(q, data)) {
            cols.push({
              key: `${q.id}:${row}`,
              header: `${head} · ${row}`,
              section: s.title,
              get: (a) => {
                const v = (a[q.id] as Record<string, number> | undefined)?.[row];
                if (v === undefined) return null;
                if (v === 0) return q.naLabel ?? "N/A";
                return labels.every((l) => /^\d$/.test(l)) ? v : labels[v - 1] ?? v;
              },
            });
          }
          break;
        }
        case "matrix":
          for (const row of rowsFor(q, data)) {
            for (const col of q.columns) {
              cols.push({
                key: `${q.id}:${row}:${col}`,
                header: `${head} · ${row} · ${col}`,
                section: s.title,
                get: (a) => {
                  const cell = (a[q.id] as Record<string, unknown> | undefined)?.[row];
                  if (cell === SKIP) return "—";
                  const v = (cell as Record<string, number> | undefined)?.[col];
                  return v ?? null;
                },
              });
            }
          }
          break;
        case "names":
          cols.push({
            key: q.id,
            header: head,
            section: s.title,
            get: (a) => (Array.isArray(a[q.id]) ? (a[q.id] as string[]).join("; ") : null),
          });
          break;
        case "text":
          cols.push({ key: q.id, header: head, section: s.title, get: (a) => (a[q.id] as string) ?? null });
          break;
        case "pledge":
          cols.push({ key: q.id, header: q.label, section: s.title, get: (a) => (a[q.id] === true ? "Yes" : null) });
          break;
      }
    }
  }
  return cols;
}

// ───────────────────────────── Analysis ─────────────────────────────

export type OptionStat = { label: string; count: number; pct: number };
export type ScoredItem = { label: string; question: string; avg: number; outOf: number; score5: number; n: number };

export type QuestionAnalysis =
  | { kind: "choice"; q: ResolvedQuestion; answered: number; options: OptionStat[]; avg: number | null; outOf: number; others: string[] }
  | { kind: "multi"; q: ResolvedQuestion; answered: number; options: OptionStat[]; others: string[] }
  | {
      kind: "grid";
      q: ResolvedQuestion;
      columns: string[];
      outOf: number;
      rows: { label: string; n: number; na: number; avg: number | null; dist: number[] }[];
      avg: number | null;
      names: OptionStat[];
    }
  | {
      kind: "matrix";
      q: ResolvedQuestion;
      columns: string[];
      rows: { label: string; rated: number; skipped: number; avgs: (number | null)[]; avg: number | null }[];
      colAvgs: (number | null)[];
    }
  | { kind: "names"; q: ResolvedQuestion; answered: number; names: OptionStat[] }
  | { kind: "text"; q: ResolvedQuestion; answered: number; terms: { term: string; count: number }[] }
  | { kind: "pledge"; q: ResolvedQuestion; answered: number; pct: number };

export type Analysis = {
  total: number;
  byBatch: { batch: string; n: number; score5: number | null }[];
  overall5: number | null;
  strengths: ScoredItem[];
  concerns: ScoredItem[];
  facultyRanking: { name: string; avg: number; ratings: number }[];
  highlights: string[];
  sections: { title: string; items: QuestionAnalysis[] }[];
};

const STOP = new Set(
  `about above after again against all also always among an and any are around as at be because been before being below
  between both but by can could did do does doing done during each even every few for from further get got had has have having
  he her here hers him his how i if in into is it its itself just like make many more most much my myself no nor not now of off
  on once only or other our ours out over own really same she should so some such than that the their theirs them then there
  these they this those through to too under until up us very was we were what when where which while who whom why will with
  would you your yours yourself academy skillage also sir mam maam ma'am thing things lot get able feel felt one two well
  good much many very really able etc`.split(/\s+/),
);

function topTerms(texts: string[], k = 8) {
  const counts = new Map<string, number>();
  for (const t of texts) {
    const seen = new Set<string>();
    for (const w of t.toLowerCase().match(/[\p{L}']{4,}/gu) ?? []) {
      const word = w.replace(/'s$/, "");
      if (STOP.has(word) || seen.has(word)) continue;
      seen.add(word); // count each word once per answer
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, k)
    .map(([term, count]) => ({ term, count }));
}

function shortLabel(q: ResolvedQuestion) {
  return (q.no ? `Q${q.no} ` : "") + (q.label.length > 70 ? q.label.slice(0, 67) + "…" : q.label);
}

export function analyse(levelIn: ResolvedLevel, data: Row[]): Analysis {
  const level = withAnsweredLabels(levelIn, data);
  const total = data.length;
  const lookup = scoringLookup(level.sections.flatMap((s) => s.questions));
  const scored: ScoredItem[] = [];
  const facultyAgg = new Map<string, number[]>();
  const sections: Analysis["sections"] = [];

  for (const s of level.sections) {
    const items: QuestionAnalysis[] = [];
    for (const q of s.questions) {
      const values = data.map((r) => r.answers);
      switch (q.type) {
        case "single": {
          const all = [...q.options, ...(q.other ? [q.other] : [])];
          const picked = values.map((a) => a[q.id]).filter((v): v is string => typeof v === "string");
          const options = all.map((label) => {
            const count = picked.filter((p) => p === label).length;
            return { label: optionLabel(q, label), count, pct: pct(count, picked.length) };
          });
          let avg: number | null = null;
          let outOf = 5;
          if (q.scores) {
            outOf = Math.max(...q.scores.filter((x): x is number => x !== null));
            const nums = picked.map((p) => q.scores![q.options.indexOf(p)]).filter((x): x is number => x != null);
            avg = mean(nums);
            if (avg !== null) {
              scored.push({ label: shortLabel(q), question: q.label, avg: round(avg), outOf, score5: round((avg / outOf) * 5), n: nums.length });
            }
          }
          const others = values.map((a) => a[q.id + OTHER_SUFFIX]).filter((x): x is string => typeof x === "string");
          items.push({ kind: "choice", q, answered: picked.length, options, avg: avg === null ? null : round(avg), outOf, others });
          break;
        }
        case "multi": {
          const all = [...q.options, ...(q.other ? [q.other] : [])];
          const lists = values.map((a) => a[q.id]).filter((v): v is string[] => Array.isArray(v));
          const options = all
            .map((label) => {
              const count = lists.filter((l) => l.includes(label)).length;
              return { label, count, pct: pct(count, lists.length) };
            })
            .sort((a, b) => b.count - a.count);
          const others = values.map((a) => a[q.id + OTHER_SUFFIX]).filter((x): x is string => typeof x === "string");
          items.push({ kind: "multi", q, answered: lists.length, options, others });
          break;
        }
        case "grid": {
          const columns = gridColumns(q);
          const outOf = columns.length;
          const rows = rowsFor(q, data).map((label) => {
            const nums = values
              .map((a) => (a[q.id] as Record<string, number> | undefined)?.[label])
              .filter((x): x is number => typeof x === "number");
            const rated = nums.filter((n) => n > 0);
            const dist = columns.map((_, i) => rated.filter((n) => n === i + 1).length);
            const avg = mean(rated);
            if (avg !== null) {
              scored.push({ label: `${label}`, question: shortLabel(q), avg: round(avg), outOf, score5: round((avg / outOf) * 5), n: rated.length });
            }
            return { label, n: rated.length, na: nums.length - rated.length, avg: avg === null ? null : round(avg), dist };
          });
          const allNums = rows.flatMap((r) => r.dist.flatMap((c, i) => Array(c).fill(i + 1) as number[]));
          const nameCounts = new Map<string, number>();
          if (q.nameField) {
            for (const a of values) {
              const n = a[q.id + NAME_SUFFIX];
              if (typeof n === "string" && n) nameCounts.set(n, (nameCounts.get(n) ?? 0) + 1);
            }
          }
          const named = [...nameCounts.values()].reduce((x, y) => x + y, 0);
          const names = [...nameCounts.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count, pct: pct(count, named) }));
          const avg = mean(allNums);
          items.push({ kind: "grid", q, columns, outOf, rows, avg: avg === null ? null : round(avg), names });
          break;
        }
        case "matrix": {
          const rows = rowsFor(q, data).map((label) => {
            let skipped = 0;
            const cells: Record<string, number>[] = [];
            for (const a of values) {
              const c = (a[q.id] as Record<string, unknown> | undefined)?.[label];
              if (c === SKIP) skipped++;
              else if (c && typeof c === "object") cells.push(c as Record<string, number>);
            }
            const avgs = q.columns.map((col) => {
              const m = mean(cells.map((c) => c[col]).filter((x): x is number => typeof x === "number"));
              return m === null ? null : round(m);
            });
            const flat = cells.flatMap((c) => q.columns.map((col) => c[col]).filter((x): x is number => typeof x === "number"));
            const avg = mean(flat);
            if (q.rowHeader.toLowerCase().includes("faculty")) {
              const agg = facultyAgg.get(label) ?? [];
              agg.push(...flat);
              facultyAgg.set(label, agg);
            } else if (avg !== null) {
              scored.push({ label, question: shortLabel(q), avg: round(avg), outOf: 5, score5: round(avg), n: cells.length });
            }
            return { label, rated: cells.length, skipped, avgs, avg: avg === null ? null : round(avg) };
          });
          const colAvgs = q.columns.map((_, i) => {
            const xs = rows.map((r) => r.avgs[i]).filter((x): x is number => x !== null);
            const m = mean(xs);
            return m === null ? null : round(m);
          });
          items.push({ kind: "matrix", q, columns: q.columns, rows, colAvgs });
          break;
        }
        case "names": {
          const counts = new Map<string, { label: string; count: number }>();
          let answered = 0;
          for (const a of values) {
            const list = a[q.id];
            if (!Array.isArray(list) || !list.length) continue;
            answered++;
            for (const n of list as string[]) {
              const key = n.toLowerCase().replace(/\s+/g, " ").trim();
              const e = counts.get(key) ?? { label: n, count: 0 };
              e.count++;
              counts.set(key, e);
            }
          }
          const names = [...counts.values()].sort((a, b) => b.count - a.count).map((e) => ({ ...e, pct: pct(e.count, answered) }));
          items.push({ kind: "names", q, answered, names });
          break;
        }
        case "text": {
          const texts = values.map((a) => a[q.id]).filter((x): x is string => typeof x === "string" && !!x.trim());
          items.push({ kind: "text", q, answered: texts.length, terms: topTerms(texts) });
          break;
        }
        case "pledge": {
          const n = values.filter((a) => a[q.id] === true).length;
          items.push({ kind: "pledge", q, answered: n, pct: pct(n, total) });
          break;
        }
      }
    }
    sections.push({ title: s.title, items });
  }

  // Batch comparison.
  const batchMap = new Map<string, number[]>();
  const batchCount = new Map<string, number>();
  for (const r of data) {
    batchCount.set(r.batch, (batchCount.get(r.batch) ?? 0) + 1);
    const sc = responseScore(r.answers, lookup);
    if (sc !== null) batchMap.set(r.batch, [...(batchMap.get(r.batch) ?? []), sc]);
  }
  const byBatch = [...batchCount.entries()]
    .map(([batch, n]) => {
      const m = mean(batchMap.get(batch) ?? []);
      return { batch, n, score5: m === null ? null : round(m) };
    })
    .sort((a, b) => a.batch.localeCompare(b.batch));
  const allScores = data.map((r) => responseScore(r.answers, lookup)).filter((x): x is number => x !== null);
  const overall = mean(allScores);

  const minN = total >= 10 ? 3 : 1;
  const eligible = scored.filter((s) => s.n >= minN);
  // Strengths sit above the overall average, concerns below it, so the lists never overlap.
  const avg = overall ?? 0;
  const strengths = eligible
    .filter((s) => s.score5 > avg)
    .sort((a, b) => b.score5 - a.score5 || b.n - a.n)
    .slice(0, 5);
  const concerns = eligible
    .filter((s) => s.score5 < avg)
    .sort((a, b) => a.score5 - b.score5 || b.n - a.n)
    .slice(0, 5);

  const facultyRanking = [...facultyAgg.entries()]
    .map(([name, xs]) => ({ name, avg: round(mean(xs) ?? 0), ratings: xs.length }))
    .filter((f) => f.ratings > 0)
    .sort((a, b) => b.avg - a.avg);

  return {
    total,
    byBatch,
    overall5: overall === null ? null : round(overall),
    strengths,
    concerns,
    facultyRanking,
    highlights: highlights(sections, total),
    sections,
  };
}

/** Plain-language findings picked out by simple rules. */
function highlights(sections: Analysis["sections"], total: number): string[] {
  if (!total) return [];
  const out: string[] = [];
  for (const { items } of sections) {
    for (const it of items) {
      if (it.kind === "choice" && it.answered) {
        const top = [...it.options].sort((a, b) => b.count - a.count)[0];
        if (it.avg !== null) {
          const q = it.q as Extract<ResolvedQuestion, { type: "single" }>;
          const max = it.outOf;
          const positive = it.options
            .filter((_, i) => {
              const sc = q.scores?.[i];
              return sc != null && sc >= max - 1;
            })
            .reduce((x, o) => x + o.count, 0);
          out.push(`${shortLabel(it.q)}: average ${it.avg} / ${max}; ${pct(positive, it.answered)}% gave a top-two answer.`);
        } else if (top && top.count) {
          out.push(`${shortLabel(it.q)}: most chose “${top.label}” (${top.pct}%).`);
        }
      }
      if (it.kind === "multi" && it.answered) {
        const q = it.q as Extract<ResolvedQuestion, { type: "multi" }>;
        if (q.exclusive?.length) {
          const none = it.options.filter((o) => q.exclusive!.includes(o.label)).reduce((x, o) => x + o.count, 0);
          const withIssue = it.answered - none;
          const worst = it.options.find((o) => !q.exclusive!.includes(o.label) && o.count > 0);
          out.push(
            `${shortLabel(it.q)}: ${pct(withIssue, it.answered)}% reported at least one issue` +
              (worst ? `; most common: “${worst.label}” (${worst.pct}%).` : "."),
          );
        } else {
          const top = it.options.filter((o) => o.count > 0).slice(0, 3);
          if (top.length) out.push(`${shortLabel(it.q)}: top picks ${top.map((o) => `“${o.label}” (${o.pct}%)`).join(", ")}.`);
        }
      }
    }
  }
  return out;
}
