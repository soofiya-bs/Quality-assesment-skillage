import { requireAdmin } from "@/lib/server/auth";
import { BatchManager } from "@/components/admin/BatchManager";
import { getDb } from "@/lib/db";
import { levelNames } from "@/lib/form/levels";
import { getSettings } from "@/lib/server/settings";
import { listBatches } from "@/lib/server/admin-data";

export default async function BatchesPage() {
  // Checked here as well as in the layout: Next.js renders a page alongside its layout,
  // so a layout-only check would still let the page's data into the response.
  await requireAdmin();
  const batches = await listBatches(await getDb());
  const levels = levelNames(await getSettings(await getDb())).map((l) => ({ id: l.id, short: l.short }));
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
