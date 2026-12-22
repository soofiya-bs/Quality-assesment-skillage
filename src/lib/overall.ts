/**
 * Overall analysis across all four levels, for each batch, each department and
 * the whole academy. Every rating question belongs to one theme, so different
 * levels (which ask different questions) can be compared on the same footing.
 */
import { gridColumns, levelNames, LEVELS, withRetiredChoices, type LevelName } from "./form/levels";
import type { Answers, FormSettings, LevelId, Question, ResolvedQuestion } from "./form/types";
import { LEVEL_IDS } from "./form/types";

export const THEMES: { name: string; questions: string[] }[] = [
  { name: "Admission & counselling", questions: ["i_counsellor"] },
  { name: "Academics & syllabus", questions: ["p_syllabus", "d_academic", "d_practical"] },
  {
    name: "Faculty & teaching",
    questions: ["i_faculty", "p_fac_overall", "p_fac_assist", "p_fac_matrix", "d_fac", "d_fac_matrix", "f_teaching"],
  },
  { name: "Classroom & facilities", questions: ["i_class", "p_class", "f_facilities"] },
  {
    name: "Activities & programmes",
    questions: ["i_lifelab_dev", "p_skills", "p_mock_org", "p_mock_skills", "d_expert", "f_activities"],
  },
  { name: "Personal growth & career readiness", questions: ["d_confidence", "d_prepared", "f_dev", "f_prepared"] },
  { name: "Overall satisfaction & value", questions: ["f_overall", "f_value"] },
];

const THEME_OF = new Map(THEMES.flatMap((t) => t.questions.map((q) => [q, t.name] as const)));
const QUESTION = new Map<string, Question>(LEVELS.flatMap((l) => l.sections.flatMap((s) => s.questions.map((q) => [q.id, q] as const))));
const FACULTY_MATRICES = ["p_fac_matrix", "d_fac_matrix"];

type Lookup = (id: string) => Question | ResolvedQuestion | undefined;
const paperLookup: Lookup = (id) => QUESTION.get(id);

/**
 * Finds the question to score an answer with: the admin's edited version when there is one
 * (its choices and scores may have changed), otherwise the paper form's.
 */
export function scoringLookup(questions: (Question | ResolvedQuestion)[]): Lookup {
  const mine = new Map(questions.map((q) => [q.id, q.type === "single" ? withRetiredChoices(q) : q] as const));
  return (id) => mine.get(id) ?? QUESTION.get(id);
}

/** The lookup for every level the admin has edited. */
export function formsLookup(forms: FormSettings["forms"]): Lookup {
  return scoringLookup(Object.values(forms ?? {}).flatMap((l) => (l ? [...l.sections.flatMap((s) => s.questions), ...(l.retired ?? [])] : [])));
}

const round = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Every rating in one answer, scaled to 0–5. */
function scaledScores(q: Question | ResolvedQuestion, v: unknown): number[] {
  if (q.type === "grid" && v && typeof v === "object") {
    const outOf = gridColumns(q).length;
    return Object.values(v as Record<string, number>).filter((n) => typeof n === "number" && n > 0).map((n) => (n / outOf) * 5);
  }
  if (q.type === "matrix" && v && typeof v === "object") {
    return Object.values(v as Record<string, unknown>).flatMap((cell) =>
      cell && typeof cell === "object" ? Object.values(cell as Record<string, number>).filter((n) => typeof n === "number") : [],
    );
  }
  if (q.type === "single" && q.scores && typeof v === "string") {
    const sc = q.scores[q.options.indexOf(v)];
    const max = Math.max(...q.scores.filter((x): x is number => x !== null));
    return sc == null ? [] : [(sc / max) * 5];
  }
  return [];
}

/** One response → its average per theme (/5). */
export function themeScores(answers: Answers, lookup: Lookup = paperLookup): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of THEMES) {
    const xs = t.questions.flatMap((id) => {
      const q = lookup(id);
      return q ? scaledScores(q, answers[id]) : [];
    });
    const m = mean(xs);
    if (m !== null) out[t.name] = m;
  }
  return out;
}

/** One response → one score (/5): the average of its theme scores, so no single big table dominates. */
export function responseScore(answers: Answers, lookup: Lookup = paperLookup): number | null {
  return mean(Object.values(themeScores(answers, lookup)));
}

export type OverallRow = { batch: string; department: string; level: LevelId; answers: Answers };

export type GroupStat = {
  name: string;
  responses: number;
  overall: number | null;
  byLevel: Record<LevelId, { n: number; score: number | null }>;
  themes: { name: string; score: number | null; n: number }[];
  strongest: string | null;
  weakest: string | null;
  /** Final level: “Would you recommend Skillage Academy…” */
  recommend: { yes: number; answered: number; pct: number | null };
  batches?: number;
  department?: string;
};

function groupStat(name: string, rows: OverallRow[], lookup: Lookup): GroupStat {
  const perResponse = rows.map((r) => ({ r, themes: themeScores(r.answers, lookup) }));
  const overallScores = perResponse.map((p) => mean(Object.values(p.themes))).filter((x): x is number => x !== null);

  const byLevel = Object.fromEntries(
    LEVEL_IDS.map((l) => {
      const mine = perResponse.filter((p) => p.r.level === l);
      const m = mean(mine.map((p) => mean(Object.values(p.themes))).filter((x): x is number => x !== null));
      return [l, { n: mine.length, score: m === null ? null : round(m) }];
    }),
  ) as GroupStat["byLevel"];

  const themes = THEMES.map((t) => {
    const xs = perResponse.map((p) => p.themes[t.name]).filter((x): x is number => x !== undefined);
    const m = mean(xs);
    return { name: t.name, score: m === null ? null : round(m), n: xs.length };
  });
  const scored = themes.filter((t) => t.score !== null).sort((a, b) => b.score! - a.score!);

  const finals = rows.filter((r) => r.level === "final" && typeof r.answers.f_recommend === "string");
  const yes = finals.filter((r) => r.answers.f_recommend === "Yes").length;

  const overall = mean(overallScores);
  return {
    name,
    responses: rows.length,
    overall: overall === null ? null : round(overall),
    byLevel,
    themes,
    strongest: scored.length > 1 ? scored[0].name : null,
    weakest: scored.length > 1 ? scored[scored.length - 1].name : null,
    recommend: { yes, answered: finals.length, pct: finals.length ? round((yes / finals.length) * 100) : null },
  };
}

export type OverallAnalysis = {
  whole: GroupStat;
  departments: GroupStat[];
  batches: GroupStat[];
  faculty: { name: string; avg: number; ratings: number }[];
  highlights: string[];
  /** Level names to show (the admin can rename levels). */
  levels: LevelName[];
};

export function analyseOverall(
  rows: OverallRow[],
  allBatches: { name: string; department: string }[] = [],
  levels: LevelName[] = levelNames(),
  forms?: FormSettings["forms"],
): OverallAnalysis {
  const lookup = formsLookup(forms);
  const whole = groupStat("Whole Skillage", rows, lookup);

  const deptNames = [...new Set([...allBatches.map((b) => b.department), ...rows.map((r) => r.department)])].sort();
  const departments = deptNames.map((d) => {
    const s = groupStat(d, rows.filter((r) => r.department === d), lookup);
    s.batches = new Set([...allBatches.filter((b) => b.department === d).map((b) => b.name), ...rows.filter((r) => r.department === d).map((r) => r.batch)]).size;
    return s;
  });

  const batchNames = [...new Set([...allBatches.map((b) => b.name), ...rows.map((r) => r.batch)])].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const batches = batchNames.map((b) => {
    const s = groupStat(b, rows.filter((r) => r.batch === b), lookup);
    s.department = allBatches.find((x) => x.name === b)?.department ?? rows.find((r) => r.batch === b)?.department;
    return s;
  });

  // Faculty, across both faculty rating tables (Progress and Development levels).
  const fac = new Map<string, number[]>();
  for (const r of rows) {
    for (const id of FACULTY_MATRICES) {
      const v = r.answers[id];
      if (!v || typeof v !== "object") continue;
      for (const [name, cell] of Object.entries(v as Record<string, unknown>)) {
        if (!cell || typeof cell !== "object") continue;
        const xs = Object.values(cell as Record<string, number>).filter((n) => typeof n === "number");
        if (xs.length) fac.set(name, [...(fac.get(name) ?? []), ...xs]);
      }
    }
  }
  const faculty = [...fac.entries()]
    .map(([name, xs]) => ({ name, avg: round(mean(xs)!), ratings: xs.length }))
    .sort((a, b) => b.avg - a.avg);

  return { whole, departments, batches, faculty, highlights: highlights(whole, departments, batches, levels), levels };
}

function highlights(whole: GroupStat, departments: GroupStat[], batches: GroupStat[], levels: LevelName[]): string[] {
  const out: string[] = [];
  if (!whole.responses) return out;
  out.push(
    `Across all levels, Skillage scores ${whole.overall ?? "–"} / 5 from ${whole.responses} response${whole.responses === 1 ? "" : "s"}.`,
  );
  if (whole.strongest && whole.weakest) {
    const s = whole.themes.find((t) => t.name === whole.strongest)!;
    const w = whole.themes.find((t) => t.name === whole.weakest)!;
    out.push(`Strongest theme: ${s.name} (${s.score} / 5). Weakest theme: ${w.name} (${w.score} / 5).`);
  }
  const lv = LEVEL_IDS.filter((l) => whole.byLevel[l].score !== null);
  if (lv.length >= 2) {
    const first = whole.byLevel[lv[0]].score!;
    const last = whole.byLevel[lv[lv.length - 1]].score!;
    const name = (l: LevelId) => levels.find((x) => x.id === l)?.short ?? l;
    const diff = round(last - first);
    out.push(
      diff === 0
        ? `Scores are steady from ${name(lv[0])} to ${name(lv[lv.length - 1])} (${first} / 5).`
        : `Scores ${diff > 0 ? "rise" : "fall"} from ${first} at the ${name(lv[0])} to ${last} at the ${name(lv[lv.length - 1])} (${diff > 0 ? "+" : ""}${diff}).`,
    );
  }
  const ranked = (gs: GroupStat[]) => gs.filter((g) => g.overall !== null).sort((a, b) => b.overall! - a.overall!);
  const d = ranked(departments);
  if (d.length >= 2) {
    out.push(`Department scores: ${d.map((x) => `${x.name} ${x.overall}`).join(" · ")}.`);
  }
  const b = ranked(batches);
  if (b.length >= 2) {
    out.push(`Highest-scoring batch: ${b[0].name} (${b[0].overall} / 5). Lowest: ${b[b.length - 1].name} (${b[b.length - 1].overall} / 5).`);
  }
  // A theme that is clearly weaker in one department than across the academy.
  // Only the two biggest gaps per department, so one weak department doesn't flood the list.
  for (const dep of d) {
    const gaps = dep.themes
      .map((t) => ({ t, all: whole.themes.find((x) => x.name === t.name)?.score ?? null }))
      .filter((g) => g.t.score !== null && g.all !== null && g.t.n >= 3 && g.all - g.t.score >= 0.5)
      .sort((a, b) => b.all! - b.t.score! - (a.all! - a.t.score!))
      .slice(0, 2);
    if (gaps.length) {
      out.push(
        `${dep.name} is furthest below the Skillage average on ` +
          gaps.map((g) => `“${g.t.name}” (${g.t.score} vs ${g.all})`).join(" and ") +
          ".",
      );
    }
  }
  if (whole.recommend.pct !== null) {
    out.push(`${whole.recommend.pct}% of Final Level students would recommend Skillage (${whole.recommend.yes} of ${whole.recommend.answered}).`);
  }
  const silent = batches.filter((x) => x.responses === 0).map((x) => x.name);
  if (silent.length) out.push(`No feedback yet from: ${silent.join(", ")}.`);
  return out;
}

/** Human-readable list of the questions in each theme, e.g. "Progress: Classroom Environment Q1". */
export function themeSources(): { name: string; sources: string[] }[] {
  return THEMES.map((t) => ({
    name: t.name,
    sources: t.questions.map((id) => {
      for (const l of LEVELS)
        for (const s of l.sections) {
          const q = s.questions.find((x) => x.id === id);
          if (q) return `${l.short.replace(" Level", "")}: ${s.title}${q.no ? ` Q${q.no}` : ""}`;
        }
      return id;
    }),
  }));
}
