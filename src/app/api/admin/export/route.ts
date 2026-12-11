import { getDb } from "@/lib/db";
import { buildOverallWorkbook, buildWorkbook } from "@/lib/excel";
import { analyseOverall } from "@/lib/overall";
import { levelNames, resolveLevel } from "@/lib/form/levels";
import { isLevelId } from "@/lib/form/types";
import { listAllResponses, listBatches, listResponses } from "@/lib/server/admin-data";
import { adminGuard, fail } from "@/lib/server/http";
import { getSettings, viewSettings } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  const url = new URL(req.url);
  const levelId = url.searchParams.get("level");
  const date = new Date().toISOString().slice(0, 10);
  if (levelId === "all") {
    const db = await getDb();
    const batches = await listBatches(db);
    const data = analyseOverall(
      await listAllResponses(db),
      batches.map((b) => ({ name: b.name, department: b.department })),
      levelNames(await getSettings(db)),
    );
    const buf = await buildOverallWorkbook(data);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Feedback-Overall-${date}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }
  if (!isLevelId(levelId)) return fail("Choose a level.");
  const batch = Number(url.searchParams.get("batch")) || undefined;
  const db = await getDb();
  const view = await viewSettings(db, batch);
  const level = resolveLevel(levelId, view.settings, view.department);
  const rows = await listResponses(db, levelId, batch);
  const buf = await buildWorkbook(level, rows);
  const batchPart = batch && rows[0] ? `-${rows[0].batch.replace(/[^\w-]+/g, "_")}` : "";
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Feedback-${level.short.replace(/\s+/g, "")}${batchPart}-${date}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
