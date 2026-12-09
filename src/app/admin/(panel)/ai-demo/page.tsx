import Link from "next/link";
import { AiPanel } from "@/components/admin/AiPanel";
import { AnalysisView } from "@/components/admin/AnalysisView";
import { OverallView } from "@/components/admin/OverallView";
import { analyse } from "@/lib/analysis";
import { aiConfigured } from "@/lib/ai/openai";
import { getDb } from "@/lib/db";
import { LEVELS, resolveLevel } from "@/lib/form/levels";
import { isLevelId, type LevelId } from "@/lib/form/types";
import { analyseOverall } from "@/lib/overall";
import { buildDemo } from "@/lib/server/ai";
import { requireAdmin } from "@/lib/server/auth";
import { sampleBatches } from "@/lib/ai/demo";

type Props = { searchParams: Promise<{ level?: string }> };

export default async function AiDemoPage({ searchParams }: Props) {
  // Checked here as well as in the layout (Next.js renders a page alongside its layout).
  await requireAdmin();
  const sp = await searchParams;
  const level: LevelId | "all" = sp.level === "all" ? "all" : isLevelId(sp.level) ? sp.level : "progress";
  const db = await getDb();
  const demo = await buildDemo(db, level);
  const live = aiConfigured();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>AI demo</h1>
          <p className="muted">Try the AI summary and voice questions on made-up feedback before using it on real responses.</p>
        </div>
      </div>
      <div className="demo-note">
        <p>
          <strong>Sample data only.</strong> These {demo.scope.total} responses from three sample batches are made up and
          built fresh on every visit. Nothing is saved, and your real responses are not touched.
        </p>
        <p>
          {live
            ? "The OpenAI key is set, so the summary and answers here are written by the AI (they count towards the daily AI limit)."
            : "No OpenAI key is set yet, so the summary and answers here are worked out from the statistics without AI, to show how the panel works. Once you add OPENAI_API_KEY in Vercel, this same page uses the real AI."}
        </p>
      </div>
      <div className="toolbar">
        <div className="tabs">
          {LEVELS.map((l) => (
            <Link key={l.id} href={`/admin/ai-demo?level=${l.id}`} className={l.id === level ? "active" : ""}>
              {l.short}
            </Link>
          ))}
          <Link href="/admin/ai-demo?level=all" className={level === "all" ? "active" : ""}>
            All levels (overall)
          </Link>
        </div>
      </div>
      <AiPanel level={level} label={demo.scope.label} enabled total={demo.scope.total} saved={null} demo />
      {level === "all" ? (
        <OverallView data={analyseOverall(demo.rows, sampleBatches())} />
      ) : (
        <AnalysisView
          analysis={analyse(resolveLevel(level, demo.settings), demo.rows.filter((r) => r.level === level))}
          title={`${LEVELS.find((l) => l.id === level)!.title} (sample data)`}
        />
      )}
    </>
  );
}
