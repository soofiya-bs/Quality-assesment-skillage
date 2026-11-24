import { PassThrough, type Writable } from 'node:stream';
import { setImmediate as breathe } from 'node:timers/promises';
import ExcelJS from 'exceljs';
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '../db';
import type { ReportColumn } from '../form/logic';
import { allReportColumns, answersOf, getConfig } from './forms';

const { batches, responses } = schema;
const ZONE = process.env.TIME_ZONE || 'Asia/Kolkata';
const HEAD = 3; // level, section, question
const CHUNK = 25; // responses read and written at a time, so students are served in between

const zone = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** Excel has no time zones, so shift to the academy's local time. */
function localTime(d: Date): Date {
  const p = Object.fromEntries(zone.formatToParts(d).map((x) => [x.type, Number(x.value)]));
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second));
}

type Col = Partial<ReportColumn> & { width: number; title: string; marker?: string; group?: boolean };

/** Writes the workbook: one sheet per batch, one row per response. Streams, so memory stays low. */
export async function writeWorkbook(out: Writable): Promise<void> {
  const [config, columns, batchRows] = await Promise.all([getConfig(), allReportColumns(), db.select().from(batches).orderBy(asc(batches.name))]);

  // Group columns by level, in form order; levels since deleted come last.
  const levelIds = [...new Set([...config.levels.map((l) => l.id), ...columns.map((c) => c.levelId)])];
  const cols: Col[] = levelIds.flatMap((id): Col[] => {
    const mine = columns.filter((c) => c.levelId === id);
    if (!mine.length) return [];
    return [{ title: `${mine[0].level} submitted`, level: mine[0].level.toUpperCase(), section: '', color: mine[0].color, marker: id, width: 14 },
      ...mine.map((c) => ({ ...c, title: c.question + (c.label ? ` [${c.label}]` : ''), group: true, width: 22 }))];
  });
  const meta: Col[] = [['Submitted At', 18], ['Level', 20], ['Feedback Date', 14], ['Response ID', 24]]
    .map(([title, width]) => ({ title: title as string, width: width as number, color: '#e8eaed', level: '', section: '' }));
  const all = [...meta, ...cols];
  const at = new Map(cols.map((c, i) => [c.marker ? `marker ${c.marker}` : c.key!, meta.length + i + 1]));
  const dates = new Set(cols.filter((c) => c.date).map((c) => c.key));

  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: false });
  const names = new Set<string>(['history']);
  for (const b of batchRows) {
    const mine = await db.select().from(responses).where(eq(responses.batchKey, b.key)).orderBy(asc(responses.submittedAt));
    if (!mine.length) continue;
    let name = b.name;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${b.name.slice(0, 26)} (${n})`;
    names.add(name.toLowerCase());

    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: 3, ySplit: HEAD }], properties: { outlineProperties: { summaryBelow: true, summaryRight: false } } });
    ws.columns = all.map((c, i) => ({ width: c.width, outlineLevel: c.group ? 1 : 0, style: { alignment: { vertical: 'top', wrapText: true },
      numFmt: i === 0 ? 'dd/mm/yyyy hh:mm' : i === 2 || c.date ? 'dd/mm/yyyy' : 'General' } }));
    ws.autoFilter = { from: { row: HEAD, column: 1 }, to: { row: HEAD + mine.length, column: all.length } };
    for (const head of [all.map((c) => c.level ?? ''), all.map((c) => c.section ?? ''), all.map((c) => c.title)]) {
      const row = ws.addRow(head);
      if (row.number === HEAD) row.height = 110;
      row.eachCell({ includeEmpty: true }, (cell, i) => {
        cell.font = { bold: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${(all[i - 1].color ?? '#e8eaed').slice(1).toUpperCase()}` } };
      });
      row.commit();
    }
    for (let i = 0; i < mine.length; i += CHUNK) {
      const part = mine.slice(i, i + CHUNK), values = await answersOf(part.map((r) => r.id));
      for (const r of part) {
        const row: ExcelJS.CellValue[] = []; // sparse and 1-based: unanswered columns take no space
        row[1] = localTime(r.submittedAt); row[2] = r.levelName; row[3] = new Date(`${r.feedbackDate}T00:00:00Z`); row[4] = r.id;
        const mark = at.get(`marker ${r.levelId}`);
        if (mark) row[mark] = '✓';
        for (const [key, v] of values.get(r.id)!) {
          const col = at.get(key);
          if (col) row[col] = dates.has(key) && /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T00:00:00Z`) : v;
        }
        ws.addRow(row).commit();
        await breathe();
      }
    }
    ws.commit();
    await breathe();
  }
  if (names.size === 1) wb.addWorksheet('No responses yet').commit();
  await wb.commit();
}

/** The workbook as a readable stream, for downloading. */
export function workbookStream(): PassThrough {
  const out = new PassThrough();
  writeWorkbook(out).catch((e) => out.destroy(e as Error));
  return out;
}
