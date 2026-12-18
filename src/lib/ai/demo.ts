/**
 * AI demo: made-up sample feedback (built in memory, never saved) and, when no OpenAI key
 * is set, simple answers worked out from the app's statistics, so the admin can see how
 * the AI panel works before buying credits. Nothing here touches real responses.
 */
import { analyse, type Analysis, type Row } from "../analysis";
import { gridColumns, LEVELS, resolveLevel } from "../form/levels";
import type { Answers, FormSettings, LevelId, ResolvedQuestion } from "../form/types";
import { LEVEL_IDS } from "../form/types";
import { isVisible, NAME_SUFFIX, SKIP } from "../form/validate";
import { analyseOverall, type OverallAnalysis, type OverallRow } from "../overall";

const SAMPLE_BATCHES = [
  { name: "Sample BAHM-A", department: "Business Administration and Hospital Management", mood: 0.6, size: 14 },
  { name: "Sample BAHM-B", department: "Business Administration and Hospital Management", mood: 0, size: 12 },
  { name: "Sample DM-A", department: "AI Integrated Digital Marketing", mood: -0.6, size: 10 },
];
const SAMPLE_PEOPLE = ["Ms. Anjali (sample)", "Mr. Rahul (sample)", "Ms. Neha (sample)"];

const COMMENTS = {
  good: [
    "Faculty explain every topic patiently and clear our doubts.",
    "The mock interviews really improved my confidence.",
    "Classes are well organised and the syllabus is on track.",
    "Very supportive mentors, I feel prepared for placements.",
    "Life Lab sessions were fun and useful for teamwork.",
  ],
  mixed: [
    "Good teaching, but we need more practical sessions.",
    "Syllabus is fine, but some classes start late.",
    "Faculty are helpful, the internet in the classroom is slow though.",
    "More case studies from real hospitals would help.",
    "Please share study material before the class.",
  ],
  bad: [
    "Wi-Fi keeps dropping during sessions, very hard to follow online tools.",
    "Too much theory, very few practical sessions.",
    "Class schedule changes at the last minute without notice.",
    "The lab computers are slow and some don't work.",
    "Need more one-to-one support before exams.",
  ],
};

/** Small seeded random number generator, so the sample data is the same on every load. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));

/** Facilities and internet score lower, teaching higher, so the sample has a story to tell. */
function offset(label: string): number {
  if (/internet|wi-?fi|connect|technical|computer|lab|facilit|ventilat|equipment/i.test(label)) return -1.2;
  if (/practical|schedule|timing|time/i.test(label)) return -0.6;
  if (/faculty|teach|knowledge|mentor|support|clarity|explain/i.test(label)) return 0.5;
  return 0;
}

function sampleAnswers(qs: ResolvedQuestion[], settings: FormSettings, mood: number, rand: () => number): Answers {
  const a: Answers = {};
  const score = (label: string, outOf = 5) => clamp(((3.4 + mood + offset(label) + (rand() * 2 - 1)) / 5) * outOf, 1, outOf);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  for (const q of qs) {
    if (!isVisible(q, a)) continue;
    switch (q.type) {
      case "single": {
        if (q.scores) {
          const max = Math.max(...q.scores.filter((x): x is number => x !== null));
          const target = score(q.label, max);
          let best = 0;
          q.scores.forEach((sc, i) => {
            if (sc !== null && Math.abs(sc - target) < Math.abs((q.scores![best] ?? 99) - target)) best = i;
          });
          a[q.id] = q.options[best];
        } else {
          // Lean to the first options ("Yes", "Social Media"…) so the sample looks natural.
          a[q.id] = q.options[Math.min(q.options.length - 1, Math.floor(rand() * rand() * q.options.length))];
        }
        break;
      }
      case "multi": {
        const opts = q.options.filter((o) => !q.exclusive?.includes(o));
        const n = Math.min(q.max ?? 2, 1 + Math.floor(rand() * 2));
        a[q.id] = [...new Set(Array.from({ length: n }, () => pick(opts)))];
        break;
      }
      case "grid": {
        const cols = gridColumns(q).length;
        a[q.id] = Object.fromEntries(q.rows.map((r) => [r, q.naLabel && rand() < 0.1 ? 0 : score(`${q.label} ${r}`, cols)]));
        if (q.nameField) a[q.id + NAME_SUFFIX] = q.nameField.source === "faculty" ? pick(settings.faculty) : pick(SAMPLE_PEOPLE);
        break;
      }
      case "matrix": {
        a[q.id] = Object.fromEntries(
          q.rows.map((r) => {
            if (q.skipLabel && rand() < 0.3) return [r, SKIP];
            const personal = ((hash(r) % 7) - 3) / 6; // each faculty member has their own level
            return [r, Object.fromEntries(q.columns.map((c) => [c, clamp(3.4 + mood + personal + offset(r) + (rand() * 1.6 - 0.8), 1, 5)]))];
          }),
        );
        break;
      }
      case "text": {
        const tone = mood + rand() * 2 - 1;
        a[q.id] = pick(tone > 0.4 ? COMMENTS.good : tone < -0.4 ? COMMENTS.bad : COMMENTS.mixed);
        break;
      }
      case "names":
        a[q.id] = q.source === "faculty" ? [...new Set([pick(settings.faculty), pick(settings.faculty)])] : [pick(SAMPLE_PEOPLE)];
        break;
      case "pledge":
        a[q.id] = true;
        break;
    }
  }
  return a;
}

export type DemoRow = OverallRow & Row;

/** About 36 sample students per level, in 3 sample batches over 2 departments. */
export function sampleRows(settings: FormSettings): DemoRow[] {
  const rows: DemoRow[] = [];
  for (const level of LEVEL_IDS) {
    const qs = resolveLevel(level, settings).sections.flatMap((s) => s.questions);
    for (const b of SAMPLE_BATCHES) {
      const rand = rng(hash(level + b.name));
      for (let i = 0; i < b.size; i++) {
        rows.push({
          id: `sample-${level}-${b.name}-${i}`,
          batch: b.name,
          department: b.department,
          level,
          submittedOn: "2026-12-01",
          answers: sampleAnswers(qs, settings, b.mood, rand),
        });
      }
    }
  }
  return rows;
}

export function sampleBatches() {
  return SAMPLE_BATCHES.map((b) => ({ name: b.name, department: b.department }));
}

// ---------- Answers without AI (used when no OpenAI key is set) ----------

export type DemoStats = { kind: "level"; levelName: string; a: Analysis; comments: string[] } | { kind: "all"; o: OverallAnalysis; comments: string[] };

export function demoStats(level: LevelId | "all", settings: FormSettings, rows: DemoRow[]): DemoStats {
  const commentsOf = (rs: DemoRow[]) =>
    rs.flatMap((r) => {
      const lvl = resolveLevel(r.level, settings);
      return lvl.sections.flatMap((s) => s.questions.filter((q) => q.type === "text").map((q) => r.answers[q.id])).filter((x): x is string => typeof x === "string");
    });
  if (level === "all") return { kind: "all", o: analyseOverall(rows, sampleBatches()), comments: commentsOf(rows) };
  const mine = rows.filter((r) => r.level === level);
  return { kind: "level", levelName: LEVELS.find((l) => l.id === level)!.short, a: analyse(resolveLevel(level, settings), mine), comments: commentsOf(mine) };
}

const TOPICS: { name: string; re: RegExp; action: string }[] = [
  { name: "internet and Wi-Fi", re: /internet|wi-?fi|online/i, action: "Get the classroom Wi-Fi checked and fixed before the next session." },
  { name: "more practical sessions", re: /practical|theory|case stud/i, action: "Add at least one practical or case-study session every week." },
  { name: "class timing and schedule changes", re: /schedule|late|last minute|timing/i, action: "Share the timetable a week ahead and announce changes early." },
  { name: "lab computers and equipment", re: /computer|equipment/i, action: "Repair or replace the slow lab computers." },
  { name: "supportive faculty", re: /faculty|mentor|patient|support|explain/i, action: "Keep the current mentoring approach and share it across batches." },
  { name: "mock interviews and confidence", re: /mock|interview|confiden|placement/i, action: "Run more mock interviews before placements." },
];

function themes(comments: string[]) {
  return TOPICS.map((t) => ({ ...t, n: comments.filter((c) => t.re.test(c)).length }))
    .filter((t) => t.n > 0)
    .sort((x, y) => y.n - x.n);
}

const quote = (comments: string[], re: RegExp) => comments.find((c) => re.test(c));

export function demoSummary(d: DemoStats): string {
  const th = themes(d.comments);
  const said = th.slice(0, 3).map((t) => {
    const qt = quote(d.comments, t.re);
    return `- **${t.name}** comes up in ${t.n} of ${d.comments.length} comments${qt ? `, e.g. “${qt}”` : "."}`;
  });
  if (d.kind === "all") {
    const { whole, departments, batches } = d.o;
    const themesSorted = whole.themes.filter((t) => t.score !== null).sort((a, b) => b.score! - a.score!);
    const ranked = batches.filter((b) => b.overall !== null).sort((a, b) => b.overall! - a.overall!);
    return [
      "## Overall",
      `Across all four levels, the sample academy scores **${whole.overall} / 5** from ${whole.responses} responses. ${ranked.length > 1 ? `${ranked[0].name} is happiest (${ranked[0].overall}), ${ranked.at(-1)!.name} least happy (${ranked.at(-1)!.overall}).` : ""}`,
      "## What is working well",
      ...themesSorted.slice(0, 3).map((t) => `- ${t.name}: ${t.score} / 5.`),
      "## What needs attention",
      ...themesSorted.slice(-3).reverse().map((t) => `- ${t.name}: ${t.score} / 5.`),
      ...departments.filter((x) => x.overall !== null).map((x) => `- ${x.name}: ${x.overall} / 5 overall.`),
      ...(said.length ? ["## What students are saying", ...said] : []),
      "## Suggested actions",
      ...th.filter((t) => t.name !== "supportive faculty").slice(0, 3).map((t) => `- ${t.action}`),
      `- Look first at ${ranked.at(-1)?.name ?? "the lowest batch"}, and at its weakest theme.`,
    ].join("\n");
  }
  const { a, levelName } = d;
  const ranked = a.byBatch.filter((b) => b.score5 !== null).sort((x, y) => y.score5! - x.score5!);
  return [
    "## Overall",
    `The sample ${levelName} scores **${a.overall5} / 5** from ${a.total} responses. ${ranked.length > 1 ? `Scores range from ${ranked.at(-1)!.score5} (${ranked.at(-1)!.batch}) to ${ranked[0].score5} (${ranked[0].batch}).` : ""}`,
    "## What is working well",
    ...a.strengths.slice(0, 4).map((s) => `- ${s.label}: ${s.score5} / 5.`),
    "## What needs attention",
    ...a.concerns.slice(0, 4).map((s) => `- ${s.label}: ${s.score5} / 5.`),
    ...(said.length ? ["## What students are saying", ...said] : []),
    "## Suggested actions",
    ...th.filter((t) => t.name !== "supportive faculty").slice(0, 3).map((t) => `- ${t.action}`),
    ...(a.concerns[0] ? [`- Follow up on “${a.concerns[0].label}”, the lowest-rated item.`] : []),
  ].join("\n");
}

export function demoAnswer(d: DemoStats, question: string): string {
  const q = question.toLowerCase();
  const th = themes(d.comments);
  if (d.kind === "all") {
    const { whole, departments, batches, faculty } = d.o;
    const ranked = batches.filter((b) => b.overall !== null).sort((a, b) => b.overall! - a.overall!);
    if (/department|bahm|dm\b|digital|hospital/.test(q))
      return departments.map((x) => `${x.name} scores ${x.overall} out of 5 from ${x.responses} responses.`).join(" ");
    if (/batch|attention|worst|lowest|best|highest/.test(q))
      return `${ranked.at(-1)!.name} needs the most attention at ${ranked.at(-1)!.overall} out of 5, mainly on ${ranked.at(-1)!.weakest ?? "facilities"}. ${ranked[0].name} is doing best at ${ranked[0].overall}.`;
    if (/faculty|teacher|trainer|sir|mam/.test(q) && faculty.length)
      return `Across Progress and Development, the highest-rated faculty are ${faculty.slice(0, 3).map((f) => `${f.name} (${f.avg})`).join(", ")}. The lowest is ${faculty.at(-1)!.name} at ${faculty.at(-1)!.avg}.`;
    if (/theme|weak|strong/.test(q))
      return `The strongest theme is ${whole.strongest} and the weakest is ${whole.weakest}. Overall the sample academy scores ${whole.overall} out of 5.`;
  } else {
    const { a } = d;
    if (/batch|compare/.test(q) && a.byBatch.length)
      return a.byBatch.map((b) => `${b.batch} scores ${b.score5} out of 5 from ${b.n} responses.`).join(" ");
    if (/faculty|teacher|trainer|sir|mam/.test(q) && a.facultyRanking.length)
      return `The highest-rated faculty are ${a.facultyRanking.slice(0, 3).map((f) => `${f.name} (${f.avg} out of 5)`).join(", ")}. The lowest is ${a.facultyRanking.at(-1)!.name} at ${a.facultyRanking.at(-1)!.avg}.`;
    if (/unhappy|concern|problem|weak|worst|improve|issue|complain|attention/.test(q) && a.concerns.length)
      return `Students are least happy with ${a.concerns.slice(0, 3).map((c) => `${c.label} (${c.score5} out of 5)`).join(", ")}.${th[0] ? ` In the comments, ${th.find((t) => t.name !== "supportive faculty")?.name ?? th[0].name} comes up most.` : ""}`;
    if (/good|best|strength|happy|like|well/.test(q) && a.strengths.length)
      return `Students rate these highest: ${a.strengths.slice(0, 3).map((s) => `${s.label} (${s.score5} out of 5)`).join(", ")}.`;
  }
  if (/comment|saying|written|suggest|feedback/.test(q) && th.length)
    return `The comments mostly mention ${th.slice(0, 3).map((t) => `${t.name} (${t.n})`).join(", ")}. For example: “${quote(d.comments, th[0].re)}”`;
  const overall = d.kind === "all" ? d.o.whole.overall : d.a.overall5;
  return `The sample data scores ${overall} out of 5 overall. This demo can only answer common questions, such as which batch needs attention, faculty ratings, concerns, strengths or what students are saying. With your OpenAI key, any question works.`;
}
