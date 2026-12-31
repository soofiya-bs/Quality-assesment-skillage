/**
 * The batch report ("Quality Check Feedback Report"), in the academy's own format.
 * Everything here is worked out from one batch's answers. `composeReport` turns it into
 * simple blocks, which the preview, the clipboard copy and the Google Docs file all use,
 * so they always say the same thing. **double stars** mark bold text.
 */
import { analyse, type QuestionAnalysis, type Row } from "./analysis";
import type { LevelId, ResolvedLevel, ResolvedQuestion } from "./form/types";
import { LEVEL_IDS } from "./form/types";
import { NAME_SUFFIX, SKIP } from "./form/validate";

export type Person = { name: string; role: string };
/** What the admin types in: the app can't know these. Saved with the batch. */
export type ReportDetails = { students: number | null; preparedBy: Person; submittedTo: Person[] };

export type LevelData = { id: LevelId; level: ResolvedLevel; rows: Row[] };
export type Rated = { name: string; avg: number; n: number };
export type Teacher = Rated & { best?: string; weakest?: string; mentions: number; comments: string[] };
export type Section<T> = { from: LevelId; fromName: string; responses: number; items: T[]; comments: string[] };

export type Narrative = {
  rating: string;
  teachers: string;
  subjects: string;
  positives: string[];
  negatives: string[];
  improvements: string[];
  activities: string;
  activitySuggestions: string[];
  conclusion: string;
};

export type Report = {
  batch: string;
  levelId: LevelId;
  levelName: string;
  responses: number;
  areas: { id: string; name: string; avg: number }[];
  overall: number | null;
  teachers: Section<Teacher> | null;
  facultyAreas: { name: string; avg: number }[];
  subjects: Section<Rated> | null;
  narrative: Narrative;
};

const round = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const score = (n: number) => `${n.toFixed(2)}/5`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Short names for the rating table, and what to do when an area scores low. */
const AREAS: Record<string, [name: string, action?: string]> = {
  i_counsellor: ["Admission & Counselling", "Give new students clearer information on course details, fees and syllabus during admission."],
  i_lifelab_dev: ["Life Lab Programme", "Strengthen the Life Lab sessions with more activities that build confidence and communication."],
  i_faculty: ["Interaction with Faculty & Staff", "Encourage regular one-to-one contact between faculty and new students."],
  i_class: ["Classroom Environment", "Review the classroom facilities that students rated low."],
  p_syllabus: ["Syllabus Coverage of Subjects", "Review the syllabus plan and give revision support in the subjects rated low."],
  p_skills: ["Usefulness of Academic Activities", "Plan the activities around the skills students rated low."],
  p_mock_org: ["Mock Interview Experience", "Strengthen mock interviews with better scheduling, more practice and structured feedback."],
  p_mock_skills: ["Skills Gained from Mock Interviews", "Give each student personal feedback after every mock interview."],
  p_fac_overall: ["Faculty Overall Rating", "Discuss the feedback with the faculty team and agree on support for students."],
  p_fac_assist: ["Faculty Support", "Set fixed times when students can clear doubts with faculty."],
  p_fac_matrix: ["Faculty Performance (all faculty)", "Share each faculty member’s ratings with them and plan support where needed."],
  p_class: ["Classroom Environment", "Review the classroom facilities that students rated low."],
  d_academic: ["Academic Learning Experience", "Adjust the teaching pace and give extra explanation on difficult topics."],
  d_practical: ["Practical Sessions & Real-life Examples", "Increase practical sessions and real-world examples."],
  d_expert: ["Expert Talks", "Choose expert talks that match students’ course and career goals."],
  d_fac: ["Faculty Effectiveness", "Make sessions more interactive and give students more room to ask questions."],
  d_fac_matrix: ["Faculty Performance (all faculty)", "Share each faculty member’s ratings with them and plan support where needed."],
  d_confidence: ["Growth in Confidence", "Give students more chances to present and lead in class."],
  d_prepared: ["Workplace Readiness", "Add more workplace-style tasks and industry exposure."],
  f_facilities: ["Facilities & Infrastructure", "Review the facilities that students rated low."],
  f_teaching: ["Teaching Quality & Support", "Discuss the feedback with the faculty team and agree on support for students."],
  f_activities: ["Activities & Programmes", "Improve or replace the activities rated low."],
  f_dev: ["Student Development", "Give more focused practice in the skills rated low."],
  f_prepared: ["Workplace Readiness", "Add more workplace-style tasks and industry exposure."],
  f_overall: ["Overall Course Experience", "Follow up with students on what affected their overall experience."],
  f_value: ["Value of the Course", "Follow up with students on what would have made the course more valuable to them."],
};
const ACTIVITY_AREAS = ["p_skills", "i_lifelab_dev", "d_expert", "f_activities"];

const areaName = (q: ResolvedQuestion) => AREAS[q.id]?.[0] ?? clip(q.label, 70);
const isActivity = (q: ResolvedQuestion) => ACTIVITY_AREAS.includes(q.id) || ("rowsFrom" in q && (q.rowsFrom === "activities" || q.rowsFrom === "finalActivities"));

/** One figure out of 5 for a rating question. */
function areaScore(it: QuestionAnalysis): number | null {
  if (it.kind === "choice" || it.kind === "grid") return it.avg === null ? null : (it.avg / it.outOf) * 5;
  if (it.kind === "matrix") {
    const rated = it.rows.filter((r) => r.avg !== null);
    const n = rated.reduce((a, r) => a + r.rated, 0);
    return n ? rated.reduce((a, r) => a + r.avg! * r.rated, 0) / n : null;
  }
  return null;
}

const questionsOf = (l: ResolvedLevel) => l.sections.flatMap((s) => s.questions);

/** Written answers worth quoting: real sentences, each once. Student names are never added. */
function comments(d: LevelData, pick: (q: ResolvedQuestion) => boolean): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of questionsOf(d.level)) {
    if (q.type !== "text" || !pick(q)) continue;
    for (const r of d.rows) {
      const v = r.answers[q.id];
      if (typeof v !== "string") continue;
      const t = v.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
      if (t.split(" ").length < 4 || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      out.push(clip(t, 220));
    }
  }
  return out;
}

/** An even spread of `n` items, so one question doesn't fill the list. */
function spread<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  return Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]);
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Ratings in one level, grouped by faculty member. */
function teachersIn(d: LevelData): Teacher[] {
  const all = new Map<string, number[]>();
  const raters = new Map<string, Set<string>>();
  const parts = new Map<string, Map<string, number[]>>();
  const mentions = new Map<string, number>();
  const add = (name: string, student: string, part: string, value: number) => {
    all.set(name, [...(all.get(name) ?? []), value]);
    raters.set(name, (raters.get(name) ?? new Set()).add(student));
    const p = parts.get(name) ?? new Map<string, number[]>();
    p.set(part, [...(p.get(part) ?? []), value]);
    parts.set(name, p);
  };
  for (const q of questionsOf(d.level)) {
    for (const r of d.rows) {
      const v = r.answers[q.id];
      if (q.type === "matrix" && q.rowsFrom === "faculty" && v && typeof v === "object") {
        for (const [name, cell] of Object.entries(v as Record<string, unknown>)) {
          if (!cell || cell === SKIP || typeof cell !== "object") continue;
          for (const [col, n] of Object.entries(cell as Record<string, unknown>)) if (typeof n === "number" && n > 0) add(name, r.id, col, n);
        }
      } else if (q.type === "grid" && v && typeof v === "object") {
        const outOf = q.columns?.length ?? 5;
        const about = r.answers[q.id + NAME_SUFFIX];
        for (const [row, n] of Object.entries(v as Record<string, unknown>)) {
          if (typeof n !== "number" || n <= 0) continue;
          if (q.rowsFrom === "faculty") add(row, r.id, areaName(q), (n / outOf) * 5);
          else if (q.nameField?.source === "faculty" && typeof about === "string" && about) add(about, r.id, row, (n / outOf) * 5);
        }
      } else if ((q.type === "names" && q.source === "faculty") || ((q.type === "single" || q.type === "multi") && q.optionsFrom === "faculty")) {
        for (const n of Array.isArray(v) ? v : [v]) if (typeof n === "string" && n) mentions.set(n, (mentions.get(n) ?? 0) + 1);
      }
    }
  }
  const written = comments(d, () => true);
  const names = [...new Set([...all.keys(), ...mentions.keys()])];
  return names
    .map((name) => {
      const ranked = [...(parts.get(name) ?? [])].map(([k, xs]) => [k, mean(xs)!] as const).sort((a, b) => b[1] - a[1]);
      const differs = ranked.length > 1 && ranked[0][1] - ranked[ranked.length - 1][1] >= 0.1;
      return {
        name,
        avg: round(mean(all.get(name) ?? []) ?? 0),
        n: raters.get(name)?.size ?? 0,
        best: differs ? ranked[0][0] : undefined,
        weakest: differs ? ranked[ranked.length - 1][0] : undefined,
        mentions: mentions.get(name) ?? 0,
        comments: spread(about(written, name), 3),
      };
    })
    .sort((a, b) => b.avg - a.avg || b.mentions - a.mentions || a.name.localeCompare(b.name));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Comments that mention a name ("Hiba Mam" also matches "Hiba"). */
function about(written: string[], name: string, wholeName = false): string[] {
  const word = wholeName ? name : name.split(" ")[0];
  if (word.length < 3) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(word)}(?![\\p{L}\\p{N}])`, "iu");
  return written.filter((c) => re.test(c));
}

function subjectsIn(d: LevelData): Rated[] {
  const got = new Map<string, { xs: number[]; who: Set<string> }>();
  for (const q of questionsOf(d.level)) {
    if ((q.type !== "grid" && q.type !== "matrix") || q.rowsFrom !== "subjects") continue;
    const outOf = q.type === "grid" ? q.columns?.length ?? 5 : 5;
    for (const r of d.rows) {
      const v = r.answers[q.id];
      if (!v || typeof v !== "object") continue;
      for (const [name, cell] of Object.entries(v as Record<string, unknown>)) {
        const xs = (cell && typeof cell === "object" ? Object.values(cell) : [cell]).filter((n): n is number => typeof n === "number" && n > 0);
        if (!xs.length) continue;
        const e = got.get(name) ?? { xs: [], who: new Set<string>() };
        e.xs.push(...xs.map((n) => (n / outOf) * 5));
        e.who.add(r.id);
        got.set(name, e);
      }
    }
  }
  return [...got].map(([name, e]) => ({ name, avg: round(mean(e.xs)!), n: e.who.size })).sort((a, b) => b.avg - a.avg);
}

const FACULTY_RE = /facult|teacher|teaching|lecturer/i;
const SUBJECT_RE = /subject|syllabus|topic/i;
const SUGGEST_RE = /suggest|additional|improve|recommend/i;

/** The report's own level first; if it doesn't ask this, the batch's nearest other level that does. */
function firstWith<T>(levels: LevelData[], levelId: LevelId, find: (d: LevelData) => T[], text: (q: ResolvedQuestion) => boolean): Section<T> | null {
  const at = LEVEL_IDS.indexOf(levelId);
  const order = [...levels].sort((a, b) => {
    const da = LEVEL_IDS.indexOf(a.id) - at;
    const db = LEVEL_IDS.indexOf(b.id) - at;
    return Math.abs(da) - Math.abs(db) || da - db;
  });
  for (const d of order) {
    const items = d.rows.length ? find(d) : [];
    if (items.length) return { from: d.id, fromName: d.level.short, responses: d.rows.length, items, comments: comments(d, text) };
  }
  return null;
}

/** `levels` holds this one batch's answers for every level. */
export function buildReport(batch: string, levelId: LevelId, levels: LevelData[]): Report {
  const d = levels.find((l) => l.id === levelId)!;
  const a = analyse(d.level, d.rows);
  const items = a.sections.flatMap((s) => s.items);
  const areas = items.flatMap((it) => {
    const s = areaScore(it);
    return s === null ? [] : [{ id: it.q.id, name: areaName(it.q), avg: round(s) }];
  });
  const overall = mean(areas.map((x) => x.avg));

  const teachers = firstWith(levels, levelId, teachersIn, (q) => FACULTY_RE.test(q.label));
  const subjects = firstWith(levels, levelId, subjectsIn, (q) => SUBJECT_RE.test(q.label) || q.id === "p_syllabus_experience");
  if (teachers) {
    // Comments already listed under a teacher aren't repeated.
    const used = new Set(teachers.items.flatMap((t) => t.comments));
    teachers.comments = spread(teachers.comments.filter((c) => !used.has(c)), 5);
  }
  if (subjects) subjects.comments = spread(subjects.comments, 5);

  const facultyAreas: Report["facultyAreas"] = [];
  const src = teachers && levels.find((l) => l.id === teachers.from)!;
  if (src) {
    for (const it of analyse(src.level, src.rows).sections.flatMap((s) => s.items)) {
      if (it.kind === "matrix" && "rowsFrom" in it.q && it.q.rowsFrom === "faculty") {
        it.columns.forEach((name, i) => it.colAvgs[i] !== null && facultyAreas.push({ name, avg: it.colAvgs[i]! }));
      }
    }
  }

  const base = {
    batch,
    levelId,
    levelName: d.level.short,
    responses: d.rows.length,
    areas,
    overall: overall === null ? null : round(overall),
    teachers,
    facultyAreas,
    subjects,
  };
  return { ...base, narrative: writeNarrative(base, items, d) };
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The written parts, from the figures alone. The AI can rewrite them (see `parseNarrative`). */
function writeNarrative(r: Omit<Report, "narrative">, items: QuestionAnalysis[], d: LevelData): Narrative {
  const ranked = [...r.areas].sort((a, b) => b.avg - a.avg);
  const half = Math.floor(ranked.length / 2);
  const top = ranked.slice(0, Math.min(3, Math.max(1, half))).filter((x) => x.avg >= 3.5);
  const low = [...ranked].reverse().slice(0, Math.min(3, half)).filter((x) => !top.includes(x) && x.avg < 4.5);
  const mood = r.overall === null ? "" : r.overall >= 4 ? "a generally positive" : r.overall >= 3 ? "a mixed" : "a difficult";
  const names = (xs: { name: string }[]) => list(xs.map((x) => x.name));

  const positives = top.map((x, i) => (i === 0 ? `**${x.name}** received the highest rating at **${score(x.avg)}**.` : `**${x.name}** was rated well at **${score(x.avg)}**.`));
  const negatives = low.map((x, i) => (i === 0 ? `**${x.name} received the lowest rating at ${score(x.avg)}**.` : `${x.name} scored **${score(x.avg)}**, below most other areas.`));

  // The best and weakest single items inside the tables.
  const cells = items.flatMap((it) =>
    it.kind === "grid"
      ? it.rows.flatMap((x) => (x.avg === null || !x.n ? [] : [{ name: x.label, area: areaName(it.q), avg: (x.avg / it.outOf) * 5 }]))
      : it.kind === "matrix" && !("rowsFrom" in it.q && it.q.rowsFrom === "faculty")
        ? it.rows.flatMap((x) => (x.avg === null ? [] : [{ name: x.label, area: areaName(it.q), avg: x.avg }]))
        : [],
  );
  const bySize = [...cells].sort((a, b) => b.avg - a.avg);
  const bestCell = bySize[0];
  const worstCell = bySize[bySize.length - 1];
  if (bestCell && bestCell.avg >= 4) positives.push(`Within ${bestCell.area}, **${bestCell.name}** was rated highest at **${score(bestCell.avg)}**.`);
  if (worstCell && worstCell !== bestCell && worstCell.avg < 4) negatives.push(`Within ${worstCell.area}, **${worstCell.name}** was rated lowest at **${score(worstCell.avg)}**.`);

  for (const it of items) {
    if (it.kind === "choice" && it.q.id === "f_recommend" && it.answered) {
      const yes = it.options.find((o) => o.label === "Yes")?.count ?? 0;
      (yes / it.answered >= 0.7 ? positives : negatives).push(`**${yes} of ${it.answered} students** would recommend Skillage Academy.`);
    }
    if (it.kind === "multi" && it.q.type === "multi" && it.q.exclusive?.length) {
      const none = it.q.exclusive;
      for (const o of it.options.filter((o) => o.count && !none.includes(o.label)).slice(0, 2)) {
        negatives.push(`${plural(o.count, "student")} of ${it.answered} reported: **${o.label.replace(/\.$/, "")}**.`);
      }
    }
  }

  const improvements = low.flatMap((x) => {
    const action = AREAS[x.id]?.[1];
    return [action ?? `Review **${x.name}** with the students and plan how to improve it.`];
  });
  const weakSubjects = (r.subjects?.items ?? []).filter((s) => s.avg < 4).slice(-2);
  if (weakSubjects.length) improvements.push(`Provide additional explanations or revision support in **${names(weakSubjects)}**.`);
  const wishes = spread(comments(d, (q) => SUGGEST_RE.test(q.label) && !/activit|programme/i.test(q.label)), 4);
  improvements.push(...wishes.map((c) => `A student wrote: “${c}”`));

  const actItems = items.filter((it) => isActivity(it.q) && areaScore(it) !== null);
  const actAvg = mean(actItems.map((it) => areaScore(it)!));
  const actRows = actItems
    .flatMap((it) => (it.kind === "grid" ? it.rows.map((x) => ({ name: x.label, avg: x.avg === null ? null : (x.avg / it.outOf) * 5 })) : it.kind === "matrix" ? it.rows.map((x) => ({ name: x.label, avg: x.avg })) : []))
    .filter((x): x is { name: string; avg: number } => x.avg !== null)
    .sort((x, y) => y.avg - x.avg);
  const useful = actAvg === null ? "" : actAvg >= 4 ? "generally found the academic activities useful" : actAvg >= 3 ? "found the academic activities fairly useful" : "did not find the academic activities very useful";
  const activities =
    actAvg === null
      ? "This level of the form does not ask students to rate the academic activities."
      : `Students ${useful}, with a **${score(actAvg)} average rating**.${actRows.length > 1 ? ` The highest rated was **${actRows[0].name}** (${score(actRows[0].avg)}) and the lowest was **${actRows[actRows.length - 1].name}** (${score(actRows[actRows.length - 1].avg)}).` : ""}`;

  const rated = (r.teachers?.items ?? []).filter((t) => t.n);
  const teachers = !r.teachers
    ? "This batch has not rated individual faculty members yet."
    : rated.length
      ? `Students rated ${plural(rated.length, "faculty member")}. **${rated[0].name}** received the highest average at **${score(rated[0].avg)}**${rated.length > 1 ? `, and the average across all faculty is **${score(round(mean(rated.map((t) => t.avg))!))}**` : ""}.${
          r.facultyAreas.length > 1
            ? (() => {
                const f = [...r.facultyAreas].sort((x, y) => y.avg - x.avg);
                return ` Across all faculty, ${f[0].name} was the strongest area (${score(f[0].avg)}) and ${f[f.length - 1].name} the lowest (${score(f[f.length - 1].avg)}).`;
              })()
            : ""
        }`
      : "Students named these faculty members in their answers.";

  const subs = r.subjects?.items ?? [];
  const subjects = !subs.length
    ? "This batch has not rated its subjects yet. Students rate each subject in the Progress Level form."
    : subs.length === 1
      ? `**${subs[0].name}** was rated **${score(subs[0].avg)}**.`
      : `**${subs[0].name}** received the highest rating at **${score(subs[0].avg)}**, while **${subs[subs.length - 1].name}** received the lowest at **${score(subs[subs.length - 1].avg)}**.`;

  const lowText = low.length ? ` However, ${names(low)} received comparatively lower ratings, showing where more support is needed.` : "";
  return {
    rating: r.overall === null ? "There are no ratings to analyse yet." : `The feedback reflects ${mood} learning experience${top.length ? `, with ${names(top)} receiving the strongest ratings` : ""}.${lowText}`,
    teachers,
    subjects,
    positives,
    negatives,
    improvements,
    activities,
    activitySuggestions: spread(comments(d, (q) => SUGGEST_RE.test(q.label) && /activit|programme/i.test(q.label)), 6).map((c) => `“${c}”`),
    conclusion:
      r.overall === null
        ? "There is not enough feedback for a conclusion yet."
        : `The ${r.batch} batch shows ${mood} learning experience, with an overall rating of **${score(r.overall)}**.${top.length ? ` ${names(top)} ${top.length === 1 ? "is the major strength" : "are the major strengths"} of the batch.` : ""}${
            low.length ? ` The comparatively lower scores for ${names(low)} show where additional support can further improve the students’ progress and overall learning experience.` : ""
          }`,
  };
}

// ───────────────────────── AI wording ─────────────────────────

const HEADINGS: [heading: string, key: keyof Narrative, bullets: boolean][] = [
  ["Rating comment", "rating", false],
  ["Teachers", "teachers", false],
  ["Subjects", "subjects", false],
  ["Strong Positive Areas", "positives", true],
  ["Negative Areas", "negatives", true],
  ["Areas for Improvement", "improvements", true],
  ["Activities", "activities", false],
  ["Activity suggestions", "activitySuggestions", true],
  ["Overall Conclusion", "conclusion", false],
];
export const AI_HEADINGS = HEADINGS.map(([h, , bullets]) => ({ heading: h, bullets }));

/** Reads the AI's text back into the report. A part it left out keeps the app's own wording. */
export function parseNarrative(text: string, fallback: Narrative): Narrative {
  const out: Narrative = { ...fallback };
  for (const part of text.split(/^##\s+/m).slice(1)) {
    const nl = part.indexOf("\n");
    if (nl < 0) continue;
    const h = HEADINGS.find(([name]) => name.toLowerCase() === part.slice(0, nl).trim().toLowerCase());
    const lines = part.slice(nl + 1).split("\n").map((l) => l.trim()).filter(Boolean);
    if (!h || !lines.length) continue;
    const plain = lines.map((l) => l.replace(/^([-•●*]|\d+[.)])\s+/, ""));
    if (h[2]) (out[h[1]] as string[]) = plain.slice(0, 10);
    else (out[h[1]] as string) = plain.join(" ");
  }
  return out;
}

/** The report's figures as text for the AI. No student names: they are not in the report either. */
export function reportFacts(r: Report): string {
  return [
    `Batch ${r.batch}, ${r.levelName}, ${r.responses} responses.`,
    `Overall feedback rating shown in the report: ${r.overall === null ? "none" : score(r.overall)} (the average of the areas below).`,
    `Areas: ${r.areas.map((a) => `${a.name} ${score(a.avg)}`).join("; ") || "none"}.`,
    r.teachers
      ? `Teachers (from ${r.teachers.fromName}): ${r.teachers.items.map((t) => `${t.name}${t.n ? ` ${score(t.avg)} from ${t.n} students${t.best ? `, best ${t.best}, lowest ${t.weakest}` : ""}` : ""}${t.mentions ? `, named by ${t.mentions}` : ""}${t.comments.length ? `, comments: ${t.comments.map((c) => `“${c}”`).join(" ")}` : ""}`).join("; ")}.`
      : "Teachers: not rated yet.",
    r.subjects
      ? `Subjects (from ${r.subjects.fromName}): ${r.subjects.items.map((s) => `${s.name} ${score(s.avg)} from ${s.n} students`).join("; ")}. Comments: ${r.subjects.comments.map((c) => `“${c}”`).join(" ") || "none"}`
      : "Subjects: not rated yet.",
  ].join("\n");
}

// ───────────────────────── The document ─────────────────────────

export type Block =
  | { kind: "title"; text: string }
  | { kind: "date"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "text"; text: string; justify?: boolean; /** extra space above */ gap?: boolean }
  | { kind: "bullets"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][]; /** share of the page width, in % */ widths: number[]; center?: number[] }
  | { kind: "rule" };

const BLANK = "____________________";
const ORDINALS: Record<LevelId, string> = { initial: "1st", progress: "2nd", development: "3rd", final: "4th" };
const personLine = (p: Person) => [p.name, p.role].filter(Boolean).join(" | ");

export function reportTitle(r: Report): string {
  return `Quality Check Feedback Report | ${r.batch}`;
}

export function composeReport(r: Report, details: ReportDetails, date: string, narrative: Narrative = r.narrative): Block[] {
  const { students } = details;
  const rateOk = !!students && students >= r.responses;
  const rate = rateOk ? `${Math.round((r.responses / students) * 1000) / 10}%` : null;
  const out: Block[] = [
    { kind: "title", text: reportTitle(r) },
    { kind: "date", text: date },
    { kind: "rule" },
    { kind: "heading", text: "Overview" },
    {
      kind: "table",
      head: ["Item", "Details"],
      widths: [30, 54],
      rows: [
        ["Batch", r.batch],
        ["Feedback Form Level", `${ORDINALS[r.levelId]} Level (${r.levelName})`],
        ["No. Students", students ? plural(students, "Student") : BLANK],
        ["Responses Received", plural(r.responses, "Student")],
        ["Response Rate", rate ? `**${rate}**` : BLANK],
      ],
    },
    {
      kind: "text",
      justify: true,
      text: rate
        ? `The ${r.batch} batch consists of ${plural(students!, "student")}, out of which ${plural(r.responses, "student")} (${rate}) ${r.responses === 1 ? "has" : "have"} submitted the Quality Check feedback. This report is based on the responses received from ${r.responses === 1 ? "this student" : `these ${r.responses} students`}.`
        : `This report is based on the Quality Check feedback received from ${plural(r.responses, "student")} of the ${r.batch} batch.`,
    },
    { kind: "rule" },
    { kind: "heading", text: "Feedback Rating Analysis" },
  ];
  if (r.areas.length) {
    out.push({ kind: "table", head: ["Area", "Average Rating"], widths: [54, 26], center: [1], rows: r.areas.map((a) => [a.name, `**${score(a.avg)}**`]) });
    out.push({ kind: "heading", text: `Overall Feedback Rating: ${score(r.overall!)}` });
  }
  out.push({ kind: "text", justify: true, text: narrative.rating }, { kind: "rule" });

  const source = (s: Section<unknown>) =>
    s.from === r.levelId ? [] : [{ kind: "text" as const, text: `Based on this batch’s ${s.fromName} feedback (${plural(s.responses, "response")}).` }];

  out.push({ kind: "heading", text: "Teachers’ Feedback" });
  if (r.teachers) {
    out.push(...source(r.teachers));
    const rated = r.teachers.items.filter((t) => t.n);
    if (rated.length) {
      out.push({
        kind: "table",
        head: ["Teacher", "Average Rating", "Rated by", "Strongest area", "Needs attention"],
        widths: [26, 16, 14, 22, 22],
        center: [1, 2],
        rows: rated.map((t) => [t.name, `**${score(t.avg)}**`, plural(t.n, "student"), t.best ?? "–", t.weakest ?? "–"]),
      });
    }
    out.push({ kind: "text", justify: true, text: narrative.teachers });
    const named = r.teachers.items.filter((t) => t.mentions);
    if (named.length) out.push({ kind: "text", text: `Named by students: ${named.sort((a, b) => b.mentions - a.mentions).map((t) => `**${t.name}** (${t.mentions})`).join(", ")}.` });
    const said = [...r.teachers.items.flatMap((t) => t.comments.map((c) => `**${t.name}:** “${c}”`)), ...r.teachers.comments.map((c) => `“${c}”`)];
    if (said.length) out.push({ kind: "text", text: "**What students said about teaching:**" }, { kind: "bullets", items: said });
  } else out.push({ kind: "text", text: narrative.teachers });
  out.push({ kind: "rule" });

  out.push({ kind: "heading", text: "Subject Feedback" });
  if (r.subjects) {
    out.push(...source(r.subjects));
    out.push({ kind: "table", head: ["Subject", "Average Rating", "Rated by"], widths: [48, 22, 18], center: [1, 2], rows: r.subjects.items.map((s) => [s.name, `**${score(s.avg)}**`, plural(s.n, "student")]) });
    out.push({ kind: "text", justify: true, text: narrative.subjects });
    if (r.subjects.comments.length) out.push({ kind: "text", text: "**What students said about the subjects:**" }, { kind: "bullets", items: r.subjects.comments.map((c) => `“${c}”`) });
  } else out.push({ kind: "text", text: narrative.subjects });
  out.push({ kind: "rule" });

  const bullets = (heading: string, items: string[], none: string) => {
    out.push({ kind: "heading", text: heading }, items.length ? { kind: "bullets", items } : { kind: "text", text: none }, { kind: "rule" });
  };
  bullets("Strong Positive Areas", narrative.positives, "No area stood out as a clear strength in this feedback.");
  bullets("Negative Areas", narrative.negatives, "No area received a low rating in this feedback.");
  bullets("Areas for Improvement", narrative.improvements, "Students did not raise specific improvements.");

  out.push({ kind: "heading", text: "Student Development & Academic Activity Analysis" }, { kind: "text", text: narrative.activities });
  if (narrative.activitySuggestions.length) out.push({ kind: "text", text: narrative.activitySuggestions.every((x) => x.startsWith("“")) ? "What students wrote about the activities:" : "The feedback suggests that students would benefit from:" }, { kind: "bullets", items: narrative.activitySuggestions });
  out.push({ kind: "heading", text: "Overall Conclusion" }, { kind: "text", justify: true, text: narrative.conclusion });

  const to = details.submittedTo.filter((p) => p.name || p.role);
  out.push({ kind: "text", gap: true, text: "**Prepared by:**" });
  out.push({ kind: "text", text: details.preparedBy.name || BLANK });
  if (details.preparedBy.role) out.push({ kind: "text", text: details.preparedBy.role });
  out.push({ kind: "text", gap: true, text: "**Submitted to:**" }, ...(to.length ? to.map((p) => ({ kind: "text" as const, text: personLine(p) })) : [{ kind: "text" as const, text: BLANK }]));
  return out;
}

/** Splits **bold** marks into plain pieces. */
export function runs(text: string): { text: string; bold: boolean }[] {
  return text.split("**").map((t, i) => ({ text: t, bold: i % 2 === 1 })).filter((x) => x.text);
}

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\*\*/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const person = (v: unknown): Person => {
  const p = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { name: has(p, "name") ? line(p.name, 80) : "", role: has(p, "role") ? line(p.role, 80) : "" };
};

/** Checks what the admin typed (or what is stored). Returns an error message on bad input. */
export function cleanDetails(v: unknown): ReportDetails | string {
  const d = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  let students: number | null = null;
  if (d.students !== null && d.students !== undefined && d.students !== "") {
    const n = Number(d.students);
    if (!Number.isInteger(n) || n < 1 || n > 1000) return "The number of students must be a whole number from 1 to 1000.";
    students = n;
  }
  const submittedTo = (Array.isArray(d.submittedTo) ? d.submittedTo : []).slice(0, 10).map(person).filter((p) => p.name || p.role);
  return { students, preparedBy: person(d.preparedBy), submittedTo };
}

