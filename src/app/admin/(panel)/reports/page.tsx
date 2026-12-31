import Link from "next/link";
import { ReportFilter } from "@/components/admin/ReportFilter";
import { ReportView } from "@/components/admin/ReportView";
import { aiConfigured } from "@/lib/ai/openai";
import { getDb } from "@/lib/db";
import { levelNames } from "@/lib/form/levels";
import { isLevelId, LEVEL_IDS, type LevelId } from "@/lib/form/types";
import { listBatches } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { today } from "@/lib/server/http";
import { loadReport, reportDetails } from "@/lib/server/report";
import { getSettings } from "@/lib/server/settings";

type Props = { searchParams: Promise<{ level?: string; batch?: string }> };

export default async function ReportsPage({ searchParams }: Props) {
  // Checked here as well as in the layout (see the Responses page).
  await requireAdmin();
  const sp = await searchParams;
  const db = await getDb();
  const [batches, settings] = await Promise.all([listBatches(db), getSettings(db)]);
  const batch = batches.find((b) => b.id === Number(sp.batch)) ?? batches.find((b) => Object.keys(b.counts).length) ?? batches[0];
  const levelId: LevelId = isLevelId(sp.level) ? sp.level : (LEVEL_IDS.find((l) => batch?.counts[l]) ?? "initial");
  const [report, details] = batch ? await Promise.all([loadReport(db, batch.id, levelId), reportDetails(db, batch.id)]) : [null, null];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reports</h1>
          <p className="muted">
            The Quality Check Feedback Report for one batch, with teachers’ and subject feedback. Fill in the details, check the
            preview, then open it in Google Docs to edit and share.
          </p>
        </div>
      </div>
      {!batch || !report || !details ? (
        <p className="muted">Add a batch first.</p>
      ) : (
        <>
          <div className="toolbar">
            <div className="tabs">
              {levelNames(settings).map((l) => (
                <Link key={l.id} href={`/admin/reports?batch=${batch.id}&level=${l.id}`} className={l.id === levelId ? "active" : ""}>
                  {l.short} ({batch.counts[l.id] ?? 0})
                </Link>
              ))}
            </div>
            <ReportFilter batches={batches.map((b) => ({ id: b.id, name: b.name }))} value={batch.id} level={levelId} />
          </div>
          {report.responses === 0 ? (
            <p className="card pad muted">
              {batch.name} has no {report.levelName} feedback yet, so there is nothing to report. The numbers beside the levels show how
              many responses each one has.
            </p>
          ) : (
            <ReportView
              key={`${batch.id}:${levelId}`}
              batchId={batch.id}
              report={report}
              details={details}
              date={today()}
              ai={aiConfigured()}
              googleClientId={process.env.GOOGLE_CLIENT_ID?.trim() || null}
            />
          )}
        </>
      )}
    </>
  );
}
