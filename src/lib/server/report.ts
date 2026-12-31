import { eq } from "drizzle-orm";
import type { DB } from "../db";
import { batches } from "../db/schema";
import { viewLevel } from "../form/levels";
import { LEVEL_IDS, type LevelId } from "../form/types";
import { buildReport, cleanDetails, type Report, type ReportDetails } from "../report";
import { listBatches, listResponses } from "./admin-data";
import { viewSettings } from "./settings";

/** One batch's report for one level, from that batch's answers only. */
export async function loadReport(db: DB, batchId: number, levelId: LevelId): Promise<Report | null> {
  const [batch] = await db.select({ name: batches.name }).from(batches).where(eq(batches.id, batchId));
  if (!batch) return null;
  const { settings, department } = await viewSettings(db, batchId);
  const levels = await Promise.all(
    LEVEL_IDS.map(async (id) => {
      const rows = await listResponses(db, id, batchId);
      return { id, rows, level: viewLevel(id, settings, department, rows) };
    }),
  );
  return buildReport(batch.name, levelId, levels);
}

/**
 * What the admin typed for this batch. A batch without any gets the names last used for another
 * batch of the same department (a different department reports to different people).
 */
export async function reportDetails(db: DB, batchId: number): Promise<ReportDetails> {
  const [rows, list] = await Promise.all([db.select({ id: batches.id, report: batches.report }).from(batches), listBatches(db)]);
  const clean = (v: unknown): ReportDetails => {
    const d = cleanDetails(v);
    return typeof d === "string" ? { students: null, preparedBy: { name: "", role: "" }, submittedTo: [] } : d;
  };
  const own = rows.find((r) => r.id === batchId)?.report;
  if (own) return clean(own);
  const department = list.find((b) => b.id === batchId)?.department;
  const peers = new Set(list.filter((b) => b.department === department).map((b) => b.id));
  const last = rows
    .filter((r) => r.report && peers.has(r.id))
    .sort((a, b) => (b.report!.savedAt ?? "").localeCompare(a.report!.savedAt ?? ""))[0];
  return { ...clean(last?.report), students: null };
}

export async function saveReportDetails(db: DB, batchId: number, details: ReportDetails): Promise<boolean> {
  const res = await db
    .update(batches)
    .set({ report: { ...details, savedAt: new Date().toISOString() } })
    .where(eq(batches.id, batchId))
    .returning({ id: batches.id });
  return res.length > 0;
}
