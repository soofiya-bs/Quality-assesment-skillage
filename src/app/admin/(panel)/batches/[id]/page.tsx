import { requireAdmin } from "@/lib/server/auth";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RemoveName } from "@/components/admin/RemoveName";
import { getDb } from "@/lib/db";
import { batches } from "@/lib/db/schema";
import { LEVELS } from "@/lib/form/levels";
import { isLevelId } from "@/lib/form/types";
import { completionList } from "@/lib/server/admin-data";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ level?: string }> };

export default async function CompletionPage({ params, searchParams }: Props) {
  // Checked here as well as in the layout: Next.js renders a page alongside its layout,
  // so a layout-only check would still let the page's data into the response.
  await requireAdmin();
  const id = Number((await params).id);
  const sp = await searchParams;
  const level = isLevelId(sp.level) ? sp.level : "initial";
  const db = await getDb();
  const [batch] = Number.isInteger(id) ? await db.select().from(batches).where(eq(batches.id, id)) : [];
  if (!batch) notFound();
  const names = await completionList(db, id, level);

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/admin" className="back">
            ← Batches
          </Link>
          <h1>{batch.name} · who has submitted</h1>
          <p className="muted">
            Names only, so you can follow up with students who haven’t filled it in. Names are stored separately and
            are never linked to the answers.
          </p>
        </div>
      </div>
      <div className="tabs">
        {LEVELS.map((l) => (
          <Link key={l.id} href={`/admin/batches/${id}?level=${l.id}`} className={l.id === level ? "active" : ""}>
            {l.short}
          </Link>
        ))}
      </div>
      <div className="card">
        <div className="card-head">
          <h2>{names.length} submitted</h2>
        </div>
        {names.length === 0 ? (
          <p className="pad muted">Nobody has submitted this level yet.</p>
        ) : (
          <ol className="name-list">
            {names.map((n) => (
              <li key={n.id}>
                <span>{n.name}</span>
                <span className="muted small">{n.submittedOn}</span>
                <RemoveName id={n.id} name={n.name} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
