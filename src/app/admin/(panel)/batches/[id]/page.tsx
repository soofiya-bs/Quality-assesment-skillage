import { requireAdmin } from "@/lib/server/auth";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RemoveName } from "@/components/admin/RemoveName";
import { BatchListEditor } from "@/components/admin/SettingsForms";
import { getSettings } from "@/lib/server/settings";
import { getDb } from "@/lib/db";
import { batches } from "@/lib/db/schema";
import { levelNames } from "@/lib/form/levels";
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
  const [names, defaults] = await Promise.all([completionList(db, id, level), getSettings(db)]);
  const own = batch.lists ?? {};

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/admin" className="back">
            ← Batches
          </Link>
          <h1>{batch.name}</h1>
          <p className="muted">This batch’s faculty, subjects and activities, and who has submitted feedback.</p>
        </div>
      </div>
      <h2 className="section-title" id="lists">Faculty, subjects & activities</h2>
      <p className="muted">
        This batch uses the default lists from Settings unless you change a list here. Changes reach students straight
        away.
      </p>
      <div className="two-col">
        <BatchListEditor
          batchId={id}
          field="faculty"
          noun="Faculty member"
          title="Faculty"
          help="The names this batch’s students choose from in every faculty question."
          defaults={defaults.faculty}
          own={own.faculty ?? null}
        />
        <BatchListEditor
          batchId={id}
          field="subjects"
          noun="Subject"
          title="Subjects (Progress Level)"
          help="Rows of the syllabus coverage question."
          defaults={defaults.subjects}
          own={own.subjects ?? null}
        />
        <BatchListEditor
          batchId={id}
          field="activities"
          noun="Activity"
          title="Activities (Progress Level)"
          help="Attended, skills table and most helpful activity."
          defaults={defaults.activities}
          own={own.activities ?? null}
        />
        <BatchListEditor
          batchId={id}
          field="finalActivities"
          noun="Activity"
          title="Activities & programmes (Final Level)"
          help="Rows of the Final Level activities table."
          defaults={defaults.finalActivities}
          own={own.finalActivities ?? null}
        />
      </div>
      <h2 className="section-title">Who has submitted</h2>
      <p className="muted">
        So you can follow up with students who haven’t filled it in. To read a student’s answers, open{" "}
        <Link href={`/admin/responses?level=${level}&batch=${id}`}>Responses & analysis</Link>.
      </p>
      <div className="tabs">
        {levelNames(defaults).map((l) => (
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
