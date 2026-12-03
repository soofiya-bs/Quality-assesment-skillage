import { BatchManager } from "@/components/admin/BatchManager";
import { getDb } from "@/lib/db";
import { LEVELS } from "@/lib/form/levels";
import { listBatches } from "@/lib/server/admin-data";

export default async function BatchesPage() {
  const batches = await listBatches(await getDb());
  const levels = LEVELS.map((l) => ({ id: l.id, short: l.short }));
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Batches</h1>
          <p className="muted">
            Open one, several or all four levels for a batch. Students of that batch then pick from the open levels at
            the home page. Each student can submit each level once.
          </p>
        </div>
      </div>
      <BatchManager batches={batches} levels={levels} />
    </>
  );
}
