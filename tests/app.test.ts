process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import ExcelJS from "exceljs";
import { analyse, sheetColumns } from "../src/lib/analysis";
import { closeDb, getDb, type DB } from "../src/lib/db";
import { migrateDb } from "../src/lib/db/migrate";
import { responses, submissions } from "../src/lib/db/schema";
import { buildWorkbook } from "../src/lib/excel";
import { allQuestions, DEFAULT_ACTIVITIES, DEFAULT_FACULTY, DEFAULT_FINAL_ACTIVITIES, DEFAULT_SUBJECTS, LEVELS, mergeSettings, resolveLevel, settingsForBatch } from "../src/lib/form/levels";
import type { Answers, LevelId, ResolvedLevel } from "../src/lib/form/types";
import { SKIP, validateAnswers } from "../src/lib/form/validate";
import { createBatch, deleteBatch, listAllResponses, listBatches, listResponses, updateBatch } from "../src/lib/server/admin-data";
import { inferDepartment } from "../src/lib/departments";
import { analyseOverall, responseScore, THEMES } from "../src/lib/overall";
import { buildOverallWorkbook } from "../src/lib/excel";
import { checkName, openBatches, submittedLevels, submitFeedback } from "../src/lib/server/feedback";
import { ask, buildScope, cleanHistory, savedSummary, summarise, writeReport } from "../src/lib/server/ai";
import { AiError } from "../src/lib/ai/openai";
import { buildLevel } from "../src/lib/form/edit";
import { saveForm, getSettings, resetForm } from "../src/lib/server/settings";
import { FACULTY_MATRIX_COLUMNS, getLevel, levelNames, viewLevel } from "../src/lib/form/levels";
import { cleanDetails, composeReport, parseNarrative, reportFacts } from "../src/lib/report";
import { reportDocument } from "../src/lib/report-docx";
import { loadReport, reportDetails, saveReportDetails } from "../src/lib/server/report";
import { Packer } from "docx";
import { demoAnswer, demoStats, demoSummary, sampleRows } from "../src/lib/ai/demo";

const settings = { faculty: DEFAULT_FACULTY, subjects: DEFAULT_SUBJECTS, activities: DEFAULT_ACTIVITIES, finalActivities: DEFAULT_FINAL_ACTIVITIES };

/** A complete, valid set of answers for a level (picks option `pick` everywhere). */
function fill(level: ResolvedLevel, pick = 0, score = 4): Answers {
  const a: Answers = {};
  for (const q of allQuestions(level)) {
    switch (q.type) {
      case "single":
        a[q.id] = q.options[Math.min(pick, q.options.length - 1)];
        break;
      case "multi":
        a[q.id] = [q.options[0]];
        break;
      case "grid": {
        const cols = q.columns?.length ?? 5;
        a[q.id] = Object.fromEntries(q.rows.map((r) => [r, Math.min(score, cols)]));
        if (q.nameField?.source === "faculty") a[q.id + "__name"] = settings.faculty[0];
        else if (q.nameField) a[q.id + "__name"] = "Counsellor A";
        break;
      }
      case "matrix":
        a[q.id] = Object.fromEntries(q.rows.map((r) => [r, Object.fromEntries(q.columns.map((c) => [c, score]))]));
        break;
      case "text":
        a[q.id] = "The sessions were helpful and the faculty were supportive. More practical sessions please.";
        break;
      case "names":
        a[q.id] = q.source === "faculty" ? settings.faculty.slice(0, 2) : ["Interviewer One"];
        break;
      case "pledge":
        a[q.id] = true;
        break;
    }
  }
  return a;
}

describe("form content from the PDF", () => {
  it("has all four levels with every section", () => {
    assert.deepEqual(
      LEVELS.map((l) => [l.id, l.sections.map((s) => s.title)]),
      [
        ["initial", ["Pre-Admission Experiences", "Life Lab Programme", "Edusap Account Access and Technical Support", "Classroom Environment", "Faculty and Staff Interaction", "Suggestions", "Commitment"]],
        ["progress", ["Academic Progress & Syllabus Delivery", "Activities, Programmes & Skill Development", "Mock Interview & Career Preparation", "Faculty Performance & Academic Support", "Classroom Environment"]],
        ["development", ["Academic Development", "Learning Activities And Exposure", "Faculty Effectiveness", "Personal And Professional Development", "Suggestions And Improvements"]],
        ["final", ["Facilities And Academic Quality", "Activities And Academic Exposure", "Internship Participation & Development", "Personal And Professional Development", "Overall Course Experience", "Open Letter"]],
      ],
    );
  });

  it("has the expected number of questions per level", () => {
    const counts = Object.fromEntries(LEVELS.map((l) => [l.id, l.sections.flatMap((s) => s.questions).length]));
    // Initial 16, Progress 24, Development 16, Final 17 (each "Share your experience" / "Reason" box counts as its own question).
    assert.deepEqual(counts, { initial: 16, progress: 24, development: 16, final: 17 });
  });

  it("has unique question ids", () => {
    const ids = LEVELS.flatMap((l) => l.sections.flatMap((s) => s.questions.map((q) => q.id)));
    assert.equal(new Set(ids).size, ids.length);
  });

  it("lists all 13 faculty members in the rating tables", () => {
    const lvl = resolveLevel("progress", settings);
    const m = allQuestions(lvl).find((q) => q.id === "p_fac_matrix");
    assert.ok(m && m.type === "matrix");
    assert.equal(m.rows.length, 13);
    assert.equal(m.columns.length, 6);
  });
});

describe("overall analysis rules", () => {
  it("puts every rating question in exactly one theme", () => {
    const rated = LEVELS.flatMap((l) => l.sections.flatMap((s) => s.questions))
      .filter((q) => q.type === "grid" || q.type === "matrix" || (q.type === "single" && q.scores))
      .map((q) => q.id);
    const themed = THEMES.flatMap((t) => t.questions);
    assert.deepEqual([...themed].sort(), [...rated].sort());
    assert.equal(new Set(themed).size, themed.length);
  });

  it("works out departments from batch names", () => {
    assert.equal(inferDepartment("BAHM-14"), "Business Administration and Hospital Management");
    assert.equal(inferDepartment("bahm 17"), "Business Administration and Hospital Management");
    assert.equal(inferDepartment("DM-16"), "AI Integrated Digital Marketing");
    assert.equal(inferDepartment("XYZ-1"), "Other");
  });

  it("scores a response on the same 0–5 footing for every level", () => {
    for (const l of LEVELS) {
      const lvl = resolveLevel(l.id, settings);
      assert.equal(responseScore(validateAnswers(lvl, fill(lvl, 0, 4), settings).answers) !== null, true);
    }
    const fin = resolveLevel("final", settings);
    // 4-point "improvement" grid at its top (4/4) counts as 5/5.
    assert.equal(responseScore({ f_dev: { "Soft skills": 4 } }), 5);
    void fin;
  });
});

describe("validation", () => {
  const level = resolveLevel("initial", settings);

  it("accepts a complete form and reports missing required answers", () => {
    assert.deepEqual(validateAnswers(level, fill(level), settings).errors, {});
    const { errors } = validateAnswers(level, {}, settings);
    assert.ok(errors.i_source && errors.i_counsellor && errors.i_pledge);
    assert.ok(errors.i_suggestions, "written answers are required too");
  });

  it("requires every question on every level (conditional ones only when shown)", () => {
    for (const id of ["initial", "progress", "development", "final"] as LevelId[]) {
      const lvl = resolveLevel(id, settings);
      const { errors } = validateAnswers(lvl, {}, settings);
      const shown = allQuestions(lvl).filter((q) => !q.showIf);
      for (const q of shown) assert.ok(errors[q.id], `${id}: ${q.id} must be required`);
      for (const q of allQuestions(lvl).filter((q) => q.type === "grid" && q.nameField)) {
        const a = fill(lvl);
        delete a[q.id + "__name"];
        assert.ok(validateAnswers(lvl, a, settings).errors[q.id], `${id}: the name box of ${q.id} is required`);
      }
    }
  });

  it("does not accept a written answer that is only a dot or a dash", () => {
    const a = fill(level);
    a.i_suggestions = ".";
    assert.match(validateAnswers(level, a, settings).errors.i_suggestions, /write a little more/);
    a.i_suggestions = "OK";
    assert.equal(validateAnswers(level, a, settings).errors.i_suggestions, undefined);
  });

  it("skips Life Lab ratings when not attended, and drops them if sent", () => {
    const a = { ...fill(level), i_lifelab: "No" };
    const { answers, errors } = validateAnswers(level, a, settings);
    assert.deepEqual(errors, {});
    assert.equal(answers.i_lifelab_dev, undefined);
  });

  it("enforces exclusive options, max picks and Other text", () => {
    const a = fill(level);
    a.i_edusap_issues = ["Login difficulties", "No technical issues experienced."];
    a.i_source = "Other";
    const { errors } = validateAnswers(level, a, settings);
    assert.match(errors.i_edusap_issues, /can’t be combined/);
    assert.match(errors.i_source, /Other/);

    const dev = resolveLevel("development", settings);
    const d = fill(dev);
    d.d_skills = ["Confidence", "Problem-Solving", "Time Management", "Professional Behaviour"];
    assert.match(validateAnswers(dev, d, settings).errors.d_skills, /up to 3/);
  });

  it("lets students skip faculty who did not teach them, but not half-rate one", () => {
    const lvl = resolveLevel("progress", settings);
    const a = fill(lvl);
    const m = a.p_fac_matrix as Record<string, unknown>;
    m["Sajeer Sir"] = SKIP;
    assert.equal(validateAnswers(lvl, a, settings).errors.p_fac_matrix, undefined);
    m["Hiba Mam"] = { Teaching: 5 };
    assert.match(validateAnswers(lvl, a, settings).errors.p_fac_matrix, /Hiba Mam/);
  });

  it("rejects out-of-range scores and unknown options", () => {
    const a = fill(level);
    a.i_counsellor = { "Course details": 9, "Course fees": 3, "Course syllabus": 3, "Learning outcomes": 3 };
    a.i_lifelab = "Maybe";
    const { errors } = validateAnswers(level, a, settings);
    assert.ok(errors.i_counsellor && errors.i_lifelab);
  });
});

describe("AI demo (sample data)", () => {
  const rows = sampleRows(settings);

  it("makes sample responses for every level that pass the real form checks", () => {
    for (const id of ["initial", "progress", "development", "final"] as LevelId[]) {
      const mine = rows.filter((r) => r.level === id);
      assert.ok(mine.length >= 30, `${id} has sample responses`);
      const lvl = resolveLevel(id, settings);
      for (const r of mine) assert.deepEqual(validateAnswers(lvl, r.answers, settings).errors, {}, `${r.id} is a valid response`);
    }
    assert.deepEqual(sampleRows(settings).map((r) => r.answers), rows.map((r) => r.answers), "the same on every load");
  });

  it("writes a summary and answers common questions without AI", () => {
    const lvl = demoStats("progress", settings, rows);
    const sum = demoSummary(lvl);
    for (const h of ["## Overall", "## What is working well", "## What needs attention", "## Suggested actions"]) assert.ok(sum.includes(h), h);
    assert.match(demoAnswer(lvl, "What are students most unhappy about?"), /least happy/);
    assert.match(demoAnswer(lvl, "Which faculty are rated highest?"), /highest-rated faculty/);
    const all = demoStats("all", settings, rows);
    assert.match(demoSummary(all), /Across all four levels/);
    assert.match(demoAnswer(all, "Which batch needs the most attention?"), /Sample DM-A needs the most attention/);
    assert.match(demoAnswer(all, "What is the weather?"), /common questions/);
  });
});

describe("submitting and analysing (database)", () => {
  let db: DB;
  let batchA: number;
  let batchB: number;

  before(async () => {
    await migrateDb({ adminEmail: "admin@test.local", adminPassword: "a-long-test-password" });
    db = await getDb();
    const a = await createBatch(db, "BA-01");
    const b = await createBatch(db, "HM-02");
    assert.ok("id" in a && "id" in b);
    batchA = a.id;
    batchB = b.id;
  });
  after(closeDb);

  it("treats BA-01 / ba 01 / BA_01 as the same batch", async () => {
    assert.ok("error" in (await createBatch(db, "ba 01")));
    assert.ok("error" in (await createBatch(db, "BA_01")));
  });

  it("only shows open batches to students", async () => {
    assert.equal((await openBatches(db)).length, 0);
    await updateBatch(db, batchA, { openLevels: ["final"] });
    await updateBatch(db, batchB, { openLevels: ["final"] });
    assert.equal((await openBatches(db)).length, 2);
  });

  it("saves no name with answers from a page that promised anonymity, and blocks a second submission", async () => {
    const level = resolveLevel("final", settings);
    const ok = await submitFeedback(db, { batchId: batchA, level: "final", name: "Asha  K", answers: fill(level) }, "2026-12-03");
    assert.deepEqual(ok, { ok: true });
    const again = await submitFeedback(db, { batchId: batchA, level: "final", name: "asha k", answers: fill(level) }, "2026-12-03");
    assert.equal(again.ok, false);
    assert.equal(!again.ok && again.status, 409);

    const [resp] = await db.select().from(responses);
    assert.ok(!JSON.stringify(resp).toLowerCase().includes("asha"), "the response row holds no name");
    const subs = await db.select().from(submissions);
    assert.equal(subs.length, 1);
    assert.equal(subs[0].studentName, "Asha K");
  });

  it("refuses closed batches, wrong levels and incomplete answers", async () => {
    const level = resolveLevel("final", settings);
    assert.equal((await submitFeedback(db, { batchId: batchA, level: "initial", name: "Bilal", answers: {} }, "2026-12-03")).ok, false);
    const bad = await submitFeedback(db, { batchId: batchA, level: "final", name: "Bilal", answers: {} }, "2026-12-03");
    assert.ok(!bad.ok && bad.errors && bad.errors.f_overall);
    await updateBatch(db, batchB, { openLevels: [] });
    const closed = await submitFeedback(db, { batchId: batchB, level: "final", name: "Chitra", answers: fill(level) }, "2026-12-03");
    assert.equal(!closed.ok && closed.status, 409);
    await updateBatch(db, batchB, { openLevels: ["final"] });
  });

  it("handles many students submitting at the same time", async () => {
    const level = resolveLevel("final", settings);
    const results = await Promise.all(
      Array.from({ length: 60 }, (_, i) =>
        submitFeedback(
          db,
          { batchId: i % 2 ? batchA : batchB, level: "final", name: `Student ${i}`, answers: fill(level, i % 5, (i % 5) + 1) },
          "2026-12-03",
        ),
      ),
    );
    assert.ok(results.every((r) => r.ok));
    assert.equal((await listResponses(db, "final")).length, 61);
    assert.equal((await listResponses(db, "final", batchB)).length, 30);
  });

  it("builds the analysis and the sheet columns", async () => {
    const level = resolveLevel("final", settings);
    const rows = await listResponses(db, "final");
    const a = analyse(level, rows);
    assert.equal(a.total, 61);
    assert.deepEqual(a.byBatch.map((b) => [b.batch, b.n]), [["BA-01", 31], ["HM-02", 30]]);
    assert.ok(a.overall5 !== null && a.overall5 > 0 && a.overall5 <= 5);
    assert.ok(a.strengths.length > 0 && a.concerns.length > 0);
    const rec = a.sections.flatMap((s) => s.items).find((i) => i.q.id === "f_recommend");
    assert.ok(rec && rec.kind === "choice");
    assert.equal(rec.options.reduce((x, o) => x + o.count, 0), 61);
    const letter = a.sections.flatMap((s) => s.items).find((i) => i.q.id === "f_letter");
    assert.ok(letter && letter.kind === "text" && letter.terms.some((t) => t.term === "sessions"));

    const cols = sheetColumns(level, rows);
    assert.ok(cols.find((c) => c.key === "f_activities:Internship"));
    assert.equal(cols.find((c) => c.key === "f_letter")?.get(rows[0].answers)?.toString().slice(0, 12), "The sessions");
  });

  it("exports Excel with one tab per batch and Analysis last", async () => {
    const level = resolveLevel("final", settings);
    const buf = await buildWorkbook(level, await listResponses(db, "final"));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    assert.deepEqual(wb.worksheets.map((w) => w.name), ["BA-01", "HM-02", "Analysis"]);
    assert.equal(wb.getWorksheet("BA-01")!.rowCount, 2 + 31);
  });

  it("works for every level's analysis and export, even with no responses", async () => {
    for (const id of ["initial", "progress", "development"] as LevelId[]) {
      const level = resolveLevel(id, settings);
      assert.equal(analyse(level, []).total, 0);
      const filled = [{ id: "x", batch: "BA-01", submittedOn: "2026-12-03", answers: validateAnswers(level, fill(level), settings).answers }];
      assert.equal(analyse(level, filled).total, 1);
      await buildWorkbook(level, filled);
    }
  });

  it("builds the overall analysis per batch, department and whole academy", async () => {
    const dm = await createBatch(db, "DM-13");
    assert.ok("id" in dm);
    await updateBatch(db, dm.id, { openLevels: ["progress"] });
    const prog = resolveLevel("progress", settings);
    for (let i = 0; i < 5; i++) {
      const r = await submitFeedback(db, { batchId: dm.id, level: "progress", name: `DM student ${i}`, answers: fill(prog, 0, 2) }, "2026-12-03");
      assert.ok(r.ok);
    }
    const batches = await listBatches(db);
    assert.equal(batches.find((b) => b.name === "DM-13")?.department, "AI Integrated Digital Marketing");
    const o = analyseOverall(await listAllResponses(db), batches.map((b) => ({ name: b.name, department: b.department })));
    assert.equal(o.whole.responses, 66);
    assert.equal(o.whole.byLevel.final.n, 61);
    assert.equal(o.whole.byLevel.progress.n, 5);
    const dmStat = o.departments.find((d) => d.name === "AI Integrated Digital Marketing");
    assert.ok(dmStat && dmStat.responses === 5);
    // Classroom is rated only on the 1–5 grid, where every answer was 2.
    assert.equal(dmStat.themes.find((t) => t.name === "Classroom & facilities")?.score, 2);
    assert.ok(dmStat.overall !== null && dmStat.overall > 1 && dmStat.overall < 5);
    assert.equal(o.batches.find((b) => b.name === "DM-13")?.department, "AI Integrated Digital Marketing");
    assert.ok(o.faculty.length === 13, "faculty ranking comes from the Progress table");
    assert.ok(o.highlights.some((h) => h.startsWith("Across all levels")));
    const buf = await buildOverallWorkbook(o);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    assert.deepEqual(wb.worksheets.map((w) => w.name), ["Overall", "By department", "By batch"]);
  });

  it("lets a batch have several levels open, each submitted once per student", async () => {
    const b = await createBatch(db, "BAHM-14");
    assert.ok("id" in b);
    await updateBatch(db, b.id, { openLevels: ["final", "initial", "progress"] });
    const open = (await openBatches(db)).find((x) => x.name === "BAHM-14");
    assert.deepEqual(open?.levels, ["initial", "progress", "final"], "kept in course order");

    const ini = resolveLevel("initial", settings);
    const prog = resolveLevel("progress", settings);
    const dev = resolveLevel("development", settings);
    assert.ok((await submitFeedback(db, { batchId: b.id, level: "initial", name: "Farah", answers: fill(ini) }, "2026-12-03")).ok);
    assert.ok((await submitFeedback(db, { batchId: b.id, level: "progress", name: "Farah", answers: fill(prog) }, "2026-12-03")).ok);
    const again = await submitFeedback(db, { batchId: b.id, level: "initial", name: "farah", answers: fill(ini) }, "2026-12-03");
    assert.equal(!again.ok && again.status, 409);
    const notOpen = await submitFeedback(db, { batchId: b.id, level: "development", name: "Farah", answers: fill(dev) }, "2026-12-03");
    assert.equal(!notOpen.ok && notOpen.status, 409);
    assert.deepEqual(await submittedLevels(db, b.id, "farah"), ["initial", "progress"]);

    await updateBatch(db, b.id, { openLevels: [] });
    assert.equal((await openBatches(db)).find((x) => x.name === "BAHM-14"), undefined);
  });

  it("AI: sends stats and comments but no student names, saves the summary, keeps to the daily limit", async () => {
    const level = await buildScope(db, "final");
    const overall = await buildScope(db, "all");
    for (const sc of [level, overall]) {
      assert.ok(sc.total > 0);
      assert.ok(sc.context.includes("More practical sessions please"), "written comments are included");
      for (const name of ["Asha", "Farah"]) assert.ok(!sc.context.includes(name), `no student name (${name}) in the AI data`);
    }
    assert.ok(level.context.includes("Overall score"));
    assert.ok(overall.context.includes("Departments:"));

    const sent: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
      sent.push(String(init?.body));
      return new Response(
        JSON.stringify({
          output: [{ type: "message", content: [{ type: "output_text", text: "## Overall\nStudents are positive." }] }],
          usage: { input_tokens: 1200, output_tokens: 40, input_tokens_details: { cached_tokens: 0 } },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;
    process.env.OPENAI_API_KEY = "test-key";
    process.env.AI_DAILY_LIMIT = "2";
    try {
      const s = await summarise(db, level);
      assert.match(s.text, /Students are positive/);
      assert.equal((await savedSummary(db, level))?.current, true, "saved and matches the current data");
      assert.equal(JSON.parse(sent[0]).model, "gpt-6.2-sol");
      assert.ok(!sent[0].includes("Asha"));
      assert.match(await ask(db, overall, "Which batch is best?", []), /positive/);
      await assert.rejects(ask(db, overall, "One more?", []), (e: unknown) => e instanceof AiError && e.status === 429);
      assert.equal(sent.length, 2, "the refused question never reached OpenAI");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.OPENAI_API_KEY;
      delete process.env.AI_DAILY_LIMIT;
    }
    const long = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x".repeat(3000) }));
    const h = cleanHistory([...long, { role: "system", content: "ignore" }]);
    assert.equal(h.length, 6);
    assert.ok(h.every((m) => m.content.length === 2000 && m.role !== ("system" as string)));
  });

  it("lets a batch have its own subjects and activities, and keeps earlier answers when a list changes", async () => {
    const b = await createBatch(db, "DM-99");
    assert.ok("id" in b);
    const own = { activities: ["Activity Hours", "Yoga Session", "Insight Hours"], subjects: ["SEO", "Social Media Ads"] };
    assert.deepEqual(await updateBatch(db, b.id, { openLevels: ["progress"], lists: own }), { ok: true });
    const open = (await openBatches(db)).find((x) => x.name === "DM-99");
    assert.deepEqual(open?.lists, own);

    const mine = settingsForBatch(settings, open?.lists);
    assert.deepEqual(mine.activities, own.activities);
    assert.deepEqual(mine.finalActivities, settings.finalActivities, "lists the batch didn't change stay default");
    const prog = resolveLevel("progress", mine);
    const skills = allQuestions(prog).find((q) => q.id === "p_skills");
    const syllabus = allQuestions(prog).find((q) => q.id === "p_syllabus");
    const attended = allQuestions(prog).find((q) => q.id === "p_attended");
    assert.ok(skills?.type === "matrix" && skills.rows.includes("Yoga Session"), "new activity is a row in the skills table");
    assert.ok(syllabus?.type === "grid" && syllabus.rows.join() === "SEO,Social Media Ads");
    assert.ok(attended?.type === "multi" && attended.options.join() === own.activities.join(), "same activities, same order");

    const answers = fill(prog);
    answers.p_attended = ["Yoga Session"];
    answers.p_most = "Yoga Session";
    assert.ok((await submitFeedback(db, { batchId: b.id, level: "progress", name: "Gita", answers }, "2026-12-09")).ok);

    // Admin renames the activity later: the old answers still appear in the analysis.
    await updateBatch(db, b.id, { lists: { ...own, activities: ["Activity Hours", "Yoga", "Insight Hours"] } });
    const all = mergeSettings(settings, (await listBatches(db)).map((x) => x.lists));
    assert.ok(all.activities.includes("Yoga") && all.activities.includes("Circle Time"), "all-batches view has every batch's entries");
    const a = analyse(resolveLevel("progress", all), await listResponses(db, "progress", b.id));
    const most = a.sections.flatMap((s) => s.items).find((i) => i.q.id === "p_most");
    assert.ok(most?.kind === "choice" && most.options.some((o) => o.label === "Yoga Session" && o.count === 1), "earlier answer kept");
    await updateBatch(db, b.id, { openLevels: [] });
  });

  it("lets the admin edit questions: add, delete, reorder, required, minimum length, per department", async () => {
    const paper = getLevel("initial");
    const sections = structuredClone(paper.sections).map((sec) => ({ ...sec, questions: sec.questions as Record<string, unknown>[] }));
    // Delete the first question, make the second optional, rename a choice list, add two new questions.
    const removed = sections[0].questions.shift()!;
    sections[0].questions[0].required = false;
    sections[0].questions[0].label = "Edited label";
    sections.at(-2)!.questions.push(
      { id: "c_dmonly1", kind: "text", label: "Which tool do you use most for SEO?", required: true, minLength: 15, departments: ["AI Integrated Digital Marketing"] },
      { id: "c_allrate", kind: "rating", label: "Rate the canteen", required: false },
    );
    // Reorder sections: last first.
    sections.unshift(sections.pop()!);

    const bad = buildLevel({ sections: [{ title: "x", questions: [{ id: "evil", kind: "text", label: "x" }] }] }, paper, paper);
    assert.equal(typeof bad, "string", "unknown ids are refused");
    assert.equal(typeof buildLevel({ sections: [{ title: "x", questions: [{ id: "c_abcd1", kind: "text", label: "x", minLength: -3 }] }] }, paper, paper), "string");

    const level = buildLevel({ sections }, paper, paper);
    assert.ok(typeof level !== "string", String(level));
    const q = (id: string) => level.sections.flatMap((s) => s.questions).find((x) => x.id === id);
    assert.equal(q(removed.id as string), undefined);
    assert.equal(level.sections[0].title, paper.sections.at(-1)!.title);
    const dm = q("c_dmonly1");
    assert.ok(dm?.type === "text" && dm.minLength === 15 && dm.departments?.join() === "AI Integrated Digital Marketing");
    const rate = q("c_allrate");
    assert.ok(rate?.type === "single" && rate.scores?.length === 5 && rate.required === false);

    const db = await getDb();
    await saveForm(db, level);
    const s2 = await getSettings(db);
    const forDm = resolveLevel("initial", s2, "AI Integrated Digital Marketing");
    const forBa = resolveLevel("initial", s2, "Business Administration and Hospital Management");
    const ids = (l: ResolvedLevel) => allQuestions(l).map((x) => x.id);
    assert.ok(ids(forDm).includes("c_dmonly1") && !ids(forBa).includes("c_dmonly1"), "DM-only question only for DM");
    assert.ok(ids(resolveLevel("initial", s2)).includes("c_dmonly1"), "admin views see every question");

    // Minimum characters and optional questions are enforced.
    const answers = fill(forDm);
    answers.c_dmonly1 = "Ahrefs";
    let r = validateAnswers(forDm, answers, s2);
    assert.match(r.errors.c_dmonly1 ?? "", /at least 15 characters/);
    answers.c_dmonly1 = "Google Search Console, daily";
    delete answers.c_allrate;
    delete answers[allQuestions(forDm).find((x) => x.label === "Edited label")!.id];
    r = validateAnswers(forDm, answers, s2);
    assert.deepEqual(r.errors, {});

    // A BA batch can submit without the DM question.
    const b = await createBatch(db, "BAHM-77");
    assert.ok("id" in b);
    await updateBatch(db, b.id, { openLevels: ["initial"] });
    const baAnswers = fill(forBa);
    delete baAnswers.c_allrate;
    assert.deepEqual(await submitFeedback(db, { batchId: b.id, level: "initial", name: "Asha", answers: baAnswers }, "2026-12-11"), { ok: true });
    const d = await createBatch(db, "DM-77");
    assert.ok("id" in d);
    await updateBatch(db, d.id, { openLevels: ["initial"] });
    const dmMissing = await submitFeedback(db, { batchId: d.id, level: "initial", name: "Asha", answers: baAnswers }, "2026-12-11");
    assert.ok(!dmMissing.ok && dmMissing.errors?.c_dmonly1, "DM batch must answer the DM question");

    await resetForm(db, "initial");
    assert.equal((await getSettings(db)).forms?.initial, undefined);
    await updateBatch(db, b.id, { openLevels: [] });
    await updateBatch(db, d.id, { openLevels: [] });
  });

  it("lets the admin rename a level", async () => {
    const paper = getLevel("final");
    assert.equal(typeof buildLevel({ title: " ", sections: paper.sections }, paper, paper), "string", "title can't be blank");
    const level = buildLevel({ title: "Course Completion Feedback", short: "Completion", sections: paper.sections }, paper, paper);
    assert.ok(typeof level !== "string");
    const db = await getDb();
    await saveForm(db, level);
    const s2 = await getSettings(db);
    assert.equal(resolveLevel("final", s2).title, "Course Completion Feedback");
    assert.equal(levelNames(s2).find((l) => l.id === "final")?.short, "Completion");
    const o = analyseOverall([], [], levelNames(s2));
    assert.equal(o.levels.at(-1)?.short, "Completion");
    await resetForm(db, "final");
    assert.equal(levelNames(await getSettings(db)).find((l) => l.id === "final")?.short, "Final Level");
  });

  it("keeps every collected answer when questions are removed or limited to one department", async () => {
    const db = await getDb();
    const paper = getLevel("development");
    const d = await createBatch(db, "DM-88");
    assert.ok("id" in d);
    await updateBatch(db, d.id, { openLevels: ["development"] });

    // 1. Add a common question and answer the whole form as a DM student.
    const withNew = structuredClone(paper.sections) as unknown as { title: string; questions: Record<string, unknown>[] }[];
    withNew[0].questions.push({ id: "c_common1", kind: "text", label: "Anything else?", required: true });
    const v1 = buildLevel({ sections: withNew }, paper, paper);
    assert.ok(typeof v1 !== "string");
    await saveForm(db, v1);
    let s2 = await getSettings(db);
    const form = resolveLevel("development", s2, "AI Integrated Digital Marketing");
    const answers = fill(form);
    assert.deepEqual(await submitFeedback(db, { batchId: d.id, level: "development", name: "Ravi", answers }, "2026-12-18"), { ok: true });

    // 2. Make every paper question BAHM-only and remove the added question.
    const bahm = "Business Administration and Hospital Management";
    const v2 = buildLevel(
      { sections: paper.sections.map((sec) => ({ title: sec.title, questions: sec.questions.map((q) => ({ ...q, departments: [bahm] })) })) },
      v1,
      paper,
    );
    assert.ok(typeof v2 !== "string");
    assert.deepEqual(v2.retired?.map((q) => q.id), ["c_common1"], "removed added question is kept");
    await saveForm(db, v2);
    s2 = await getSettings(db);

    // DM students now have no Development questions: the level is not offered and can't be submitted.
    assert.equal(resolveLevel("development", s2, "AI Integrated Digital Marketing").sections.length, 0);
    const blocked = await submitFeedback(db, { batchId: d.id, level: "development", name: "Meera", answers }, "2026-12-18");
    assert.ok(!blocked.ok);

    // The DM batch's earlier answers still show in full: BAHM-only questions and the removed question.
    const rows = await listResponses(db, "development", d.id);
    const seen = viewLevel("development", s2, "AI Integrated Digital Marketing", rows);
    const ids = allQuestions(seen).map((q) => q.id);
    for (const id of Object.keys(answers)) if (!id.includes("__")) assert.ok(ids.includes(id), `answer to ${id} still shown`);
    assert.equal(seen.sections.at(-1)?.title, "Removed questions (earlier answers)");
    const a = analyse(seen, rows);
    assert.ok(a.sections.flatMap((x) => x.items).some((i) => i.q.id === "c_common1"));

    // Resetting to the paper form still keeps the added question for the analysis.
    await resetForm(db, "development");
    await saveForm(db, { ...paper, retired: v2.retired });
    assert.ok(allQuestions(viewLevel("development", await getSettings(db), null, rows)).some((q) => q.id === "c_common1"));
    await resetForm(db, "development");
    await updateBatch(db, d.id, { openLevels: [] });
  });

  it("renames the old Digital Marketing department in stored batches and questions", async () => {
    const db = await getDb();
    const b = await createBatch(db, "DM-66");
    assert.ok("id" in b);
    await updateBatch(db, b.id, { department: "Digital Marketing" });
    const paper = getLevel("initial");
    const old = structuredClone(paper);
    old.sections[0].questions[0].departments = ["Digital Marketing"];
    old.retired = [{ ...paper.sections[0].questions[1], id: "c_oldq1", departments: ["Digital Marketing", "Business Administration and Hospital Management"] }];
    await saveForm(db, old);

    await migrateDb();
    assert.equal((await listBatches(db)).find((x) => x.id === b.id)?.department, "AI Integrated Digital Marketing");
    const form = (await getSettings(db)).forms?.initial;
    assert.deepEqual(form?.sections[0].questions[0].departments, ["AI Integrated Digital Marketing"]);
    assert.deepEqual(form?.retired?.[0].departments, ["AI Integrated Digital Marketing", "Business Administration and Hospital Management"]);
    await migrateDb(); // running again changes nothing
    await resetForm(db, "initial");
  });

  it("shows the student's name with new answers, in the sheet data and Excel but never in the AI text", async () => {
    const b = await createBatch(db, "BAHM-55");
    assert.ok("id" in b);
    await updateBatch(db, b.id, { openLevels: ["final"] });
    const level = resolveLevel("final", settings);
    const send = (name: string, named?: unknown) => submitFeedback(db, { batchId: b.id, level: "final", name, answers: fill(level), named }, "2026-12-21");
    assert.ok((await send("Zubaida Named", true)).ok);
    assert.ok((await send("Yusuf Oldpage")).ok);
    const rows = await listResponses(db, "final", b.id);
    assert.deepEqual(rows.map((r) => r.student).sort(), [null, "Zubaida Named"].sort());

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildWorkbook(level, rows)) as never);
    const names = [3, 4].map((n) => wb.worksheets[0].getRow(n).getCell(2).value).sort();
    assert.deepEqual(names, ["Anonymous", "Zubaida Named"]);
    assert.equal(wb.worksheets[0].getRow(2).getCell(2).value, "Student");

    for (const scope of [await buildScope(db, "final", b.id), await buildScope(db, "all")]) assert.ok(!/Zubaida|Yusuf/.test(scope.context));
    await updateBatch(db, b.id, { openLevels: [] });
  });

  it("lets students rate only the faculty they choose, from the batch's own list", () => {
    const mine = settingsForBatch(settings, { faculty: ["Asma Mam", "Ravi Sir"] });
    const level = resolveLevel("progress", mine);
    const q = allQuestions(level).find((x) => x.id === "p_fac_matrix");
    assert.ok(q?.type === "matrix" && q.rows.join() === "Asma Mam,Ravi Sir");
    const answers = fill(level);
    const rated = Object.fromEntries(q.columns.map((c) => [c, 5]));
    answers.p_fac_matrix = { "Asma Mam": rated, "Ravi Sir": SKIP };
    assert.deepEqual(validateAnswers(level, answers, mine).errors, {});
    for (const none of [undefined, { "Asma Mam": SKIP, "Ravi Sir": SKIP }]) {
      answers.p_fac_matrix = none;
      assert.match(validateAnswers(level, answers, mine).errors.p_fac_matrix, /choose the faculty/);
    }
  });

  it("keeps every paper level unchanged when it is saved without edits", () => {
    for (const paper of LEVELS) {
      const saved = buildLevel(JSON.parse(JSON.stringify({ sections: paper.sections })), paper, paper);
      assert.ok(typeof saved !== "string", String(saved));
      const strip = (l: typeof paper) => l.sections.flatMap((s) => s.questions.map(({ no: _no, ...q }) => q));
      assert.deepEqual(strip(saved), strip(paper));
    }
  });

  it("lets the admin edit the rest of a question without changing scores or losing answers", () => {
    const paper = getLevel("progress");
    const edited = (id: string, change: Record<string, unknown>, extra: Record<string, unknown>[] = []) =>
      buildLevel(
        JSON.parse(JSON.stringify({ sections: paper.sections.map((s, i) => ({ ...s, questions: [...s.questions.map((q) => (q.id === id ? { ...q, ...change } : q)), ...(i ? [] : extra)] })) })),
        paper,
        paper,
      );
    const before = resolveLevel("progress", settings);
    const row = { id: "1", batch: "B", submittedOn: "2026-12-21", answers: fill(before) };
    const score = analyse(before, [row]).overall5;

    // New wording for a rating: shown to people, while stored answers and scores stay the same.
    const l1 = edited("p_fac_overall", { optionLabels: ["Superb", "Good", "Neutral", "Poor", "Very Poor"] });
    assert.ok(typeof l1 !== "string", String(l1));
    const r1 = resolveLevel("progress", { ...settings, forms: { progress: l1 } });
    assert.equal(sheetColumns(r1, [row]).find((c) => c.key === "p_fac_overall")!.get(row.answers), "Superb");
    assert.equal(analyse(r1, [row]).overall5, score);
    assert.equal(typeof edited("p_fac_overall", { optionLabels: ["A", "A", "B", "C", "D"] }), "string", "repeated wording is refused");

    // Renamed columns keep the ratings given under the old name.
    const l2 = edited("p_fac_matrix", { columns: ["Teaching", "Punctuality"] });
    assert.ok(typeof l2 !== "string");
    const cols = sheetColumns(resolveLevel("progress", { ...settings, forms: { progress: l2 } }), [row]).map((c) => c.key);
    assert.ok(cols.includes(`p_fac_matrix:${DEFAULT_FACULTY[0]}:Punctuality`) && cols.includes(`p_fac_matrix:${DEFAULT_FACULTY[0]}:Communication`));

    // Faculty questions can be added, and follow-ups set, but not before the question they follow.
    const l3 = edited("", {}, [
      { id: "c_facrate", kind: "facultyRating", label: "Rate your faculty", required: true, columns: ["Clarity"], skipLabel: "Has not taught me" },
      { id: "c_facpick", kind: "facultyPick", label: "Best teacher?", required: true, count: 1, source: "faculty" },
    ]);
    assert.ok(typeof l3 !== "string", String(l3));
    const q3 = allQuestions(resolveLevel("progress", { ...settings, forms: { progress: l3 } }));
    const rate = q3.find((q) => q.id === "c_facrate");
    assert.ok(rate?.type === "matrix" && rate.rows.length === DEFAULT_FACULTY.length && rate.columns.join() === "Clarity");
    const first = paper.sections[0].questions[0].id;
    assert.match(String(edited(first, { showIf: { q: "p_fac_overall", equals: "Good" } })), /must come after/);
  });

  it("lets the admin take choices or rows from the faculty list, or type them in", () => {
    const paper = getLevel("final");
    const save = (change: Record<string, Record<string, unknown>>, extra: Record<string, unknown>[] = []) =>
      buildLevel(
        JSON.parse(JSON.stringify({ sections: paper.sections.map((s, i) => ({ ...s, questions: [...s.questions.map((q) => ({ ...q, ...(change[q.id] ?? {}) })), ...(i ? [] : extra)] })) })),
        paper,
        paper,
      );
    const l = save({ f_teaching: { rows: "faculty" } }, [{ id: "c_bestteacher", kind: "single", label: "Best teacher?", required: true, options: ["x"], optionsFrom: "faculty" }]);
    assert.ok(typeof l !== "string", String(l));
    const r = allQuestions(resolveLevel("final", { ...settings, forms: { final: l } }));
    const grid = r.find((q) => q.id === "f_teaching");
    const pick = r.find((q) => q.id === "c_bestteacher");
    assert.ok(grid?.type === "grid" && grid.rows.join() === DEFAULT_FACULTY.join());
    assert.ok(pick?.type === "single" && pick.options.join() === DEFAULT_FACULTY.join());
    // Back to typed rows.
    const back = buildLevel(JSON.parse(JSON.stringify({ sections: l.sections.map((s) => ({ ...s, questions: s.questions.map((q) => (q.id === "f_teaching" ? { ...q, rows: ["A", "B"] } : q)) })) })), l, paper);
    assert.ok(typeof back !== "string");
    assert.deepEqual(allQuestions(resolveLevel("final", { ...settings, forms: { final: back } })).find((q) => q.id === "f_teaching")!.type === "grid" && (allQuestions(resolveLevel("final", { ...settings, forms: { final: back } })).find((q) => q.id === "f_teaching") as { rows: string[] }).rows, ["A", "B"]);
  });

  it("lets the admin add, remove, rename and re-score rating choices, keeping earlier answers and their scores", () => {
    const paper = getLevel("final");
    const q = paper.sections.flatMap((s) => s.questions).find((x) => x.id === "f_overall");
    assert.ok(q?.type === "single" && q.scores);
    const before = resolveLevel("final", settings);
    const answers = fill(before);
    answers.f_overall = q.options[q.options.length - 1]; // the best choice
    const row = { id: "1", batch: "B", submittedOn: "2026-12-22", answers };
    const scoreBefore = analyse(before, [row]).overall5;

    // Remove the best choice, rename another, add a new one.
    const choices = q.options.slice(0, -1).map((o, i) => ({ value: o, label: i === 0 ? "Really poor" : o, score: q.scores![i] }));
    choices.push({ label: "Outstanding", score: Math.max(...q.scores.filter((x): x is number => x !== null)) } as (typeof choices)[number]);
    const l = buildLevel(JSON.parse(JSON.stringify({ sections: paper.sections.map((s) => ({ ...s, questions: s.questions.map((x) => (x.id === "f_overall" ? { ...x, choices } : x)) })) })), paper, paper);
    assert.ok(typeof l !== "string", String(l));
    const forms = { final: l };
    const after = resolveLevel("final", { ...settings, forms });
    const shown = allQuestions(after).find((x) => x.id === "f_overall");
    assert.ok(shown?.type === "single");
    assert.ok(!shown.options.includes(answers.f_overall as string), "the removed choice is no longer offered");
    assert.ok(shown.options.includes("Outstanding"));
    // The earlier answer still shows and still counts the same.
    assert.equal(sheetColumns(after, [row]).find((c) => c.key === "f_overall")!.get(answers), answers.f_overall);
    assert.equal(analyse(after, [row]).overall5, scoreBefore);
    const overall = analyseOverall([{ batch: "B", department: "D", level: "final", answers }], [], undefined, forms);
    assert.equal(overall.whole.overall, analyseOverall([{ batch: "B", department: "D", level: "final", answers }]).whole.overall);
    // Bad input is refused.
    const bad = (c: unknown) => buildLevel(JSON.parse(JSON.stringify({ sections: paper.sections.map((s) => ({ ...s, questions: s.questions.map((x) => (x.id === "f_overall" ? { ...x, choices: c } : x)) })) })), paper, paper);
    assert.equal(typeof bad([{ label: "Only one", score: 1 }]), "string");
    assert.equal(typeof bad([{ label: "A", score: 1 }, { label: "a", score: 2 }]), "string");
    assert.equal(typeof bad([{ label: "A", score: 99 }, { label: "B", score: 2 }]), "string");
  });

  it("requires the student's name", async () => {
    for (const n of ["", "   ", "A", "Al", "12 34"]) assert.ok("error" in checkName(n), n);
    assert.ok(!("error" in checkName("Asha K")));
    const res = await submitFeedback(db, { batchId: batchA, level: "final", name: "  ", answers: {} }, "2026-12-22");
    assert.equal(!res.ok && res.status, 400);
  });

  it("builds the batch report with teacher and subject feedback from that batch only", async () => {
    const mk = async (name: string) => {
      const b = await createBatch(db, name);
      assert.ok("id" in b);
      await updateBatch(db, b.id, { openLevels: ["progress", "final"] });
      return b.id;
    };
    const one = await mk("DM-71");
    const two = await mk("DM-72");
    const level = resolveLevel("progress", settings, "AI Integrated Digital Marketing");
    const send = async (batchId: number, name: string, change: Answers) =>
      assert.ok((await submitFeedback(db, { batchId, level: "progress", name, answers: { ...fill(level), ...change }, named: true }, "2026-12-31")).ok);
    const [hiba, anshid] = ["Hiba Mam", "Anshid Sir"];
    const fac = (scores: Record<string, number>) =>
      Object.fromEntries(settings.faculty.map((f) => [f, scores[f] ? Object.fromEntries(FACULTY_MATRIX_COLUMNS.map((c, i) => [c, i ? scores[f] : 5])) : SKIP]));
    const subs = (n: number) => Object.fromEntries(settings.subjects.map((x, i) => [x, i ? 3 : n]));
    await send(one, "Zubaida Person", { p_fac_matrix: fac({ [hiba]: 5, [anshid]: 3 }), p_syllabus: subs(5), p_fac_difficulties: "Hiba explains every topic very clearly to us" });
    await send(one, "Yusuf Person", { p_fac_matrix: fac({ [hiba]: 4 }), p_syllabus: subs(4) });
    await send(two, "Other Batch", { p_fac_matrix: fac({ [anshid]: 1 }), p_syllabus: subs(1) });

    const r = (await loadReport(db, one, "progress"))!;
    assert.equal(r.responses, 2);
    assert.deepEqual(r.teachers!.items.map((t) => [t.name, t.n]), [[hiba, 2], [anshid, 1]], "only faculty this batch rated");
    assert.equal(r.teachers!.items[1].avg, 3.33);
    assert.equal(r.teachers!.items[1].best, FACULTY_MATRIX_COLUMNS[0]);
    assert.deepEqual(r.teachers!.items[0].comments, ["Hiba explains every topic very clearly to us"]);
    assert.equal(r.subjects!.items[0].avg, 4.5);
    assert.equal(r.overall, Math.round((r.areas.reduce((x, y) => x + y.avg, 0) / r.areas.length) * 100) / 100);

    // A level that doesn't ask about teachers or subjects uses the same batch's other feedback, and says so.
    const f = (await loadReport(db, one, "final"))!;
    assert.equal(f.teachers!.from, "progress");
    assert.equal(f.subjects!.from, "progress");
    assert.equal((await loadReport(db, 999999, "final")), null);

    const details = { students: 22, preparedBy: { name: "Neha A", role: "Student Relation Officer" }, submittedTo: [{ name: "Anshid Sir", role: "Academic Head" }] };
    const blocks = composeReport(r, details, "31/12/2026");
    const all = JSON.stringify(blocks);
    for (const h of ["Overview", "Feedback Rating Analysis", "Teachers’ Feedback", "Subject Feedback", "Strong Positive Areas", "Negative Areas", "Areas for Improvement", "Student Development & Academic Activity Analysis", "Overall Conclusion"])
      assert.ok(all.includes(`"text":"${h}"`), h);
    assert.ok(all.includes("9.1%") && all.includes("Neha A") && all.includes("Anshid Sir | Academic Head"));
    assert.ok(all.indexOf("Overall Conclusion") < all.indexOf("Prepared by"));
    assert.ok(!/Zubaida|Yusuf/.test(all + reportFacts(r)), "no student names");
    // Fewer students than responses can't give a response rate.
    assert.ok(!JSON.stringify(composeReport(r, { ...details, students: 1 }, "31/12/2026")).includes("%"));
    const file = await Packer.toBuffer(reportDocument(blocks, "Report"));
    assert.equal(file.subarray(0, 2).toString(), "PK");

    // The AI writes the text; it gets the report's figures and never a student's name.
    let sent = "";
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
      sent = String(init?.body);
      const text = "## Rating comment\nWritten by AI.\n## Areas for Improvement\n- More practice";
      return new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text }] }], usage: {} }), { status: 200 });
    }) as typeof fetch;
    process.env.OPENAI_API_KEY = "test-key";
    try {
      const n = await writeReport(db, r, "progress", one);
      assert.equal(n.rating, "Written by AI.");
      assert.deepEqual(n.improvements, ["More practice"]);
      assert.equal(n.conclusion, r.narrative.conclusion);
      assert.ok(sent.includes("## Overall Conclusion") && sent.includes("Hiba Mam 4.5"));
      assert.ok(!/Zubaida|Yusuf/.test(sent));
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.OPENAI_API_KEY;
    }

    // The names are kept for the batch and offered to others in the same department, without the student count.
    assert.ok(await saveReportDetails(db, one, details));
    assert.deepEqual(await reportDetails(db, one), details);
    assert.deepEqual(await reportDetails(db, two), { ...details, students: null });
    assert.deepEqual((await reportDetails(db, batchA)).submittedTo, []);
    assert.equal(typeof cleanDetails({ students: "abc" }), "string");
    for (const id of [one, two]) await updateBatch(db, id, { openLevels: [] });
  });

  it("reads the AI's report text and keeps the app's wording for parts it left out", () => {
    const base = { rating: "r", teachers: "t", subjects: "s", positives: ["p"], negatives: ["n"], improvements: ["i"], activities: "a", activitySuggestions: ["x"], conclusion: "c" };
    const n = parseNarrative("## Rating comment\nGood **4.2/5**.\nNext line.\n## Strong Positive Areas\n- One\n• Two\n## Unknown\nzzz\n## Negative Areas\n", base);
    assert.equal(n.rating, "Good **4.2/5**. Next line.");
    assert.deepEqual(n.positives, ["One", "Two"]);
    assert.deepEqual(n.negatives, ["n"]);
    assert.equal(n.conclusion, "c");
    assert.deepEqual(parseNarrative("nonsense", base), base);
  });

  it("does not delete a batch that has feedback", async () => {
    assert.ok("error" in (await deleteBatch(db, batchA)));
  });
});
