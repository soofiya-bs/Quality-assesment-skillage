import { THEMES, themeSources, type GroupStat, type OverallAnalysis } from "./overall";
import type { LevelName } from "./form/levels";
import ExcelJS from "exceljs";
import { analyse, sheetColumns, type Analysis, type Row } from "./analysis";
import type { ResolvedLevel } from "./form/types";

const GREEN = "FF17A589";
const SOFT = "FFE3F5F0";
const NAVY = "FF0F1B3D";

function safeName(name: string, used: Set<string>): string {
  let base = name.replace(/[\[\]:*?/\\]/g, "-").slice(0, 28).trim() || "Sheet";
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base.slice(0, 26)} ${i}`;
  used.add(n.toLowerCase());
  return n;
}

function responsesSheet(wb: ExcelJS.Workbook, name: string, level: ResolvedLevel, rows: Row[], all: Row[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 2, ySplit: 2 }] });
  const cols = sheetColumns(level, all);
  const sectionRow = ws.addRow(["", "", "", "", ...cols.map((c) => c.section)]);
  const header = ws.addRow(["#", "Student", "Date", "Batch", ...cols.map((c) => c.header)]);
  rows.forEach((r, i) => ws.addRow([i + 1, r.student ?? "Anonymous", r.submittedOn, r.batch, ...cols.map((c) => c.get(r.answers) ?? "")]));

  sectionRow.font = { bold: true, color: { argb: "FF128A72" } };
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.alignment = { wrapText: true, vertical: "top" };
  header.height = 90;
  header.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }));
  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 24;
  ws.getColumn(3).width = 12;
  ws.getColumn(4).width = 14;
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 5);
    const isText = rows.some((r) => typeof c.get(r.answers) === "string" && String(c.get(r.answers)).length > 40);
    col.width = isText ? 50 : 18;
    col.alignment = { wrapText: true, vertical: "top" };
  });
  if (rows.length) ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: cols.length + 4 } };
}

function analysisSheet(wb: ExcelJS.Workbook, name: string, level: ResolvedLevel, a: Analysis) {
  const ws = wb.addWorksheet(name);
  ws.getColumn(1).width = 60;
  for (let i = 2; i <= 9; i++) ws.getColumn(i).width = 16;
  const title = (t: string) => {
    ws.addRow([]);
    const r = ws.addRow([t]);
    r.font = { bold: true, size: 13, color: { argb: NAVY } };
  };
  const head = (cells: (string | number)[]) => {
    const r = ws.addRow(cells);
    r.font = { bold: true };
    r.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SOFT } }));
  };
  const bar = (rowFrom: number, rowTo: number, col: string, max: number) => {
    if (rowTo < rowFrom) return;
    ws.addConditionalFormatting({
      ref: `${col}${rowFrom}:${col}${rowTo}`,
      rules: [
        {
          type: "dataBar",
          priority: 1,
          minLength: 0,
          maxLength: 100,
          gradient: false,
          cfvo: [
            { type: "num", value: 0 },
            { type: "num", value: max },
          ],
          color: { argb: GREEN },
        } as ExcelJS.DataBarRuleType,
      ],
    });
  };

  const t = ws.addRow([`Analysis · ${level.title}`]);
  t.font = { bold: true, size: 16, color: { argb: NAVY } };
  ws.addRow([`Generated automatically from ${a.total} response${a.total === 1 ? "" : "s"}. Ratings are averages; “/5” scores are scaled to 5.`]);
  ws.addRow(["Overall score (all ratings, /5)", a.overall5 ?? "–"]).font = { bold: true };

  title("Responses by batch");
  head(["Batch", "Responses", "Average score /5"]);
  let from = ws.rowCount + 1;
  for (const b of a.byBatch) ws.addRow([b.batch, b.n, b.score5 ?? "–"]);
  bar(from, ws.rowCount, "C", 5);

  if (a.highlights.length) {
    title("Key findings");
    for (const h of a.highlights) ws.addRow([h]).alignment = { wrapText: true };
  }
  if (a.strengths.length) {
    title("Strongest areas");
    head(["Area", "Question", "Average", "Out of", "Responses"]);
    for (const s of a.strengths) ws.addRow([s.label, s.question, s.avg, s.outOf, s.n]);
  }
  if (a.concerns.length) {
    title("Areas needing attention");
    head(["Area", "Question", "Average", "Out of", "Responses"]);
    for (const s of a.concerns) ws.addRow([s.label, s.question, s.avg, s.outOf, s.n]);
  }
  if (a.facultyRanking.length) {
    title("Faculty ranking (all criteria, /5)");
    head(["Faculty", "Average /5", "Ratings"]);
    from = ws.rowCount + 1;
    for (const f of a.facultyRanking) ws.addRow([f.name, f.avg, f.ratings]);
    bar(from, ws.rowCount, "B", 5);
  }

  title("Question by question");
  for (const s of a.sections) {
    ws.addRow([]);
    const sr = ws.addRow([s.title]);
    sr.font = { bold: true, size: 12, color: { argb: "FF128A72" } };
    for (const it of s.items) {
      const label = (it.q.no ? `${it.q.no}. ` : "") + it.q.label;
      const lr = ws.addRow([label]);
      lr.font = { bold: true };
      lr.alignment = { wrapText: true };
      switch (it.kind) {
        case "choice":
        case "multi":
          head(["Answer", "Count", "%"]);
          from = ws.rowCount + 1;
          for (const o of it.options) ws.addRow([o.label, o.count, o.pct / 100]);
          for (let r = from; r <= ws.rowCount; r++) ws.getCell(`C${r}`).numFmt = "0.0%";
          bar(from, ws.rowCount, "B", Math.max(1, ...it.options.map((o) => o.count)));
          if (it.kind === "choice" && it.avg !== null) ws.addRow([`Average`, it.avg, `out of ${it.outOf}`]);
          ws.addRow([`Answered by ${it.answered}`]);
          if (it.others.length) ws.addRow([`Other answers: ${it.others.join("; ")}`]).alignment = { wrapText: true };
          break;
        case "grid":
          head([it.q.type === "grid" ? (it.q as { rowHeader: string }).rowHeader : "", "Average", "Out of", ...it.columns, "Not applicable"]);
          from = ws.rowCount + 1;
          for (const r of it.rows) ws.addRow([r.label, r.avg ?? "–", it.outOf, ...r.dist, r.na]);
          bar(from, ws.rowCount, "B", it.outOf);
          if (it.names.length) ws.addRow([`Named: ${it.names.map((n) => `${n.label} (${n.count})`).join(", ")}`]);
          break;
        case "matrix":
          head([(it.q as { rowHeader: string }).rowHeader, ...it.columns, "Average", "Rated by", "Skipped"]);
          from = ws.rowCount + 1;
          for (const r of it.rows) ws.addRow([r.label, ...r.avgs.map((x) => x ?? "–"), r.avg ?? "–", r.rated, r.skipped]);
          ws.addRow(["Average", ...it.colAvgs.map((x) => x ?? "–")]).font = { italic: true };
          break;
        case "names":
          head(["Name", "Mentions"]);
          for (const n of it.names) ws.addRow([n.label, n.count]);
          ws.addRow([`Answered by ${it.answered}`]);
          break;
        case "text":
          ws.addRow([`Written answers: ${it.answered} (see the batch tabs)`]);
          if (it.terms.length) ws.addRow([`Most mentioned words: ${it.terms.map((x) => `${x.term} (${x.count})`).join(", ")}`]).alignment = { wrapText: true };
          break;
        case "pledge":
          ws.addRow([`Ticked by ${it.answered} (${it.pct}%)`]);
          break;
      }
    }
  }
}

/** One tab per batch, then an Analysis tab at the end. */
export async function buildWorkbook(level: ResolvedLevel, rows: Row[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Skillage Feedback";
  wb.created = new Date();
  const used = new Set<string>();
  const batches = [...new Set(rows.map((r) => r.batch))].sort((a, b) => a.localeCompare(b));
  if (!batches.length) responsesSheet(wb, safeName("Responses", used), level, [], rows);
  for (const b of batches) responsesSheet(wb, safeName(b, used), level, rows.filter((r) => r.batch === b), rows);
  analysisSheet(wb, safeName("Analysis", used), level, analyse(level, rows));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ───────────────────────── Overall (all levels) ─────────────────────────


function groupSheet(wb: ExcelJS.Workbook, name: string, groups: GroupStat[], first: string, withDept: boolean, levels: LevelName[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  const head = [
    first,
    ...(withDept ? ["Department"] : []),
    "Responses",
    ...levels.map((l) => `${l.short} /5`),
    "Overall /5",
    ...THEMES.map((t) => `${t.name} /5`),
    "Strongest theme",
    "Weakest theme",
    "Would recommend %",
  ];
  const hr = ws.addRow(head);
  hr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hr.alignment = { wrapText: true, vertical: "top" };
  hr.height = 48;
  hr.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }));
  for (const g of groups) {
    ws.addRow([
      g.name,
      ...(withDept ? [g.department ?? ""] : []),
      g.responses,
      ...levels.map((l) => g.byLevel[l.id].score ?? ""),
      g.overall ?? "",
      ...g.themes.map((t) => t.score ?? ""),
      g.strongest ?? "",
      g.weakest ?? "",
      g.recommend.pct ?? "",
    ]);
  }
  ws.getColumn(1).width = withDept ? 16 : 46;
  if (withDept) ws.getColumn(2).width = 46;
  for (let i = withDept ? 3 : 2; i <= head.length; i++) ws.getColumn(i).width = 15;
  // Colour scale on every score column (red → green).
  const firstScore = withDept ? 4 : 3;
  const lastScore = firstScore + levels.length + THEMES.length;
  if (groups.length) {
    for (let c = firstScore; c <= lastScore; c++) {
      const col = ws.getColumn(c).letter;
      ws.addConditionalFormatting({
        ref: `${col}2:${col}${groups.length + 1}`,
        rules: [
          {
            type: "colorScale",
            priority: 1,
            cfvo: [
              { type: "num", value: 1 },
              { type: "num", value: 3 },
              { type: "num", value: 5 },
            ],
            color: [{ argb: "FFF8D7D7" }, { argb: "FFF7F6EE" }, { argb: "FFBFE8D9" }],
          } as ExcelJS.ColorScaleRuleType,
        ],
      });
    }
  }
}

/** Whole Skillage, departments, batches and faculty across every level. */
export async function buildOverallWorkbook(data: OverallAnalysis): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Skillage Feedback";
  wb.created = new Date();

  const ws = wb.addWorksheet("Overall");
  ws.getColumn(1).width = 90;
  ws.getColumn(2).width = 16;
  ws.addRow(["Overall analysis · all levels"]).font = { bold: true, size: 16, color: { argb: NAVY } };
  ws.addRow(["Every rating from all four levels, grouped into themes. Scores are out of 5; each response counts once."]);
  ws.addRow([]);
  ws.addRow(["Whole Skillage score /5", data.whole.overall ?? "–"]).font = { bold: true };
  ws.addRow(["Responses", data.whole.responses]);
  for (const l of data.levels) ws.addRow([`  ${l.short}: score /5 (responses ${data.whole.byLevel[l.id].n})`, data.whole.byLevel[l.id].score ?? "–"]);
  ws.addRow(["Would recommend Skillage (Final Level) %", data.whole.recommend.pct ?? "–"]);
  ws.addRow([]);
  ws.addRow(["By theme"]).font = { bold: true, size: 13, color: { argb: NAVY } };
  for (const t of data.whole.themes) ws.addRow([t.name, t.score ?? "–"]);
  ws.addRow([]);
  ws.addRow(["Key findings"]).font = { bold: true, size: 13, color: { argb: NAVY } };
  for (const h of data.highlights) ws.addRow([h]).alignment = { wrapText: true };
  if (data.faculty.length) {
    ws.addRow([]);
    ws.addRow(["Faculty · overall ranking (/5)", "Average", "Ratings"]).font = { bold: true, size: 13, color: { argb: NAVY } };
    for (const f of data.faculty) ws.addRow([f.name, f.avg, f.ratings]);
  }
  ws.addRow([]);
  ws.addRow(["Which questions make up each theme"]).font = { bold: true };
  for (const t of themeSources()) ws.addRow([`${t.name}: ${t.sources.join("; ")}`]).alignment = { wrapText: true };

  groupSheet(wb, "By department", data.departments, "Department", false, data.levels);
  groupSheet(wb, "By batch", data.batches, "Batch", true, data.levels);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
