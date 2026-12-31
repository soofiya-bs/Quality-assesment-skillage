import { requireAdmin } from "@/lib/server/auth";
import Link from "next/link";
import { AiPanel } from "@/components/admin/AiPanel";
import { AnalysisView } from "@/components/admin/AnalysisView";
import { BatchFilter } from "@/components/admin/BatchFilter";
import { OverallView } from "@/components/admin/OverallView";
import { Sheet } from "@/components/admin/Sheet";
import { analyse, sheetColumns } from "@/lib/analysis";
import { getDb } from "@/lib/db";
import { levelNames, viewLevel } from "@/lib/form/levels";
import { isLevelId, type LevelId } from "@/lib/form/types";
import { analyseOverall } from "@/lib/overall";
import { listAllResponses, listBatches, listResponses } from "@/lib/server/admin-data";
import { getSettings, viewSettings } from "@/lib/server/settings";
import { aiConfigured } from "@/lib/ai/openai";
import { buildScope, savedSummary } from "@/lib/server/ai";

type Props = { searchParams: Promise<{ level?: string; batch?: string }> };

export default async function ResponsesPage({ searchParams }: Props) {
  // Checked here as well as in the layout: Next.js renders a page alongside its layout,
  // so a layout-only check would still let the page's data into the response.
  await requireAdmin();
  const sp = await searchParams;
  const levelId: LevelId | "all" = sp.level === "all" ? "all" : isLevelId(sp.level) ? sp.level : "initial";
  const batchId = Number(sp.batch) || undefined;
  const db = await getDb();
  const [batches, saved] = await Promise.all([listBatches(db), getSettings(db)]);
  const names = levelNames(saved);
  const ai = await aiProps(db, levelId, batchId);

  const qs = (l: string) => `/admin/responses?level=${l}${batchId && l !== "all" ? `&batch=${batchId}` : ""}`;
  const exportUrl = `/api/admin/export?level=${levelId}${batchId && levelId !== "all" ? `&batch=${batchId}` : ""}`;

  const tabs = (
    <div className="tabs">
      {names.map((l) => (
        <Link key={l.id} href={qs(l.id)} className={l.id === levelId ? "active" : ""}>
          {l.short}
        </Link>
      ))}
      <Link href={qs("all")} className={levelId === "all" ? "active" : ""}>
        All levels (overall)
      </Link>
    </div>
  );
  const head = (
    <div className="page-head">
      <div>
        <h1>Responses & analysis</h1>
        <p className="muted">
          {levelId === "all"
            ? "Overall picture across all four levels: for the whole academy, each department and each batch."
            : "One row per student. Click a name to read that student’s full feedback. Feedback given while the form was anonymous has no name."}
        </p>
      </div>
      <div className="head-actions">
        {levelId !== "all" && batchId && (
          <Link className="btn btn-ghost" href={`/admin/reports?batch=${batchId}&level=${levelId}`}>
            Batch report
          </Link>
        )}
        <a className="btn btn-primary" href={exportUrl}>
          Download Excel
        </a>
      </div>
    </div>
  );

  if (levelId === "all") {
    const overall = analyseOverall(
      await listAllResponses(db),
      batches.map((b) => ({ name: b.name, department: b.department })),
      names,
      saved.forms,
    );
    return (
      <>
        {head}
        <div className="toolbar">{tabs}</div>
        <AiPanel {...ai} />
        <OverallView data={overall} />
      </>
    );
  }

  const [{ settings, department }, rows] = await Promise.all([viewSettings(db, batchId), listResponses(db, levelId, batchId)]);
  const level = viewLevel(levelId, settings, department, rows);
  const columns = sheetColumns(level, rows);
  const analysis = analyse(level, rows);
  const sheetHeaders = columns.map((c) => ({ key: c.key, header: c.header, section: c.section }));
  const sheetRows = rows.map((r, i) => ({
    id: r.id,
    n: i + 1,
    batch: r.batch,
    student: r.student,
    date: r.submittedOn,
    cells: columns.map((c) => c.get(r.answers)),
  }));

  return (
    <>
      {head}
      <div className="toolbar">
        {tabs}
        <BatchFilter batches={batches.map((b) => ({ id: b.id, name: b.name }))} value={batchId} level={levelId} />
      </div>
      <Sheet headers={sheetHeaders} rows={sheetRows} />
      <AiPanel {...ai} />
      <AnalysisView analysis={analysis} title={level.title} />
    </>
  );
}

/** The AI panel's starting state: whether a key is set, and the saved summary for this view. */
async function aiProps(db: Awaited<ReturnType<typeof getDb>>, level: LevelId | "all", batchId?: number) {
  const enabled = aiConfigured();
  const scope = await buildScope(db, level, batchId);
  return {
    level,
    batch: level === "all" ? undefined : batchId,
    label: scope.label,
    enabled,
    total: scope.total,
    saved: enabled ? await savedSummary(db, scope) : null,
  };
}
