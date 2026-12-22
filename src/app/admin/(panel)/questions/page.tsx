import Link from "next/link";
import { FormEditor } from "@/components/admin/FormEditor";
import { getDb } from "@/lib/db";
import { DEPARTMENT_PREFIXES, OTHER_DEPARTMENT } from "@/lib/departments";
import { currentLevel, levelNames } from "@/lib/form/levels";
import { isLevelId, type LevelId } from "@/lib/form/types";
import { listBatches } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/settings";

type Props = { searchParams: Promise<{ level?: string }> };

export default async function QuestionsPage({ searchParams }: Props) {
  // Checked here as well as in the layout (see the Settings page).
  await requireAdmin();
  const sp = await searchParams;
  const levelId: LevelId = isLevelId(sp.level) ? sp.level : "initial";
  const db = await getDb();
  const [settings, batches] = await Promise.all([getSettings(db), listBatches(db)]);
  const level = currentLevel(levelId, settings);
  const departments = [...new Set([...Object.values(DEPARTMENT_PREFIXES), ...batches.map((b) => b.department)])].filter(
    (d) => d && d !== OTHER_DEPARTMENT,
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Questions</h1>
          <p className="muted">
            Rename each level, and edit, add, reorder and delete its questions. Make a question required, set a minimum number of
            characters for a written answer, or show it to one department only. Choices and rows can be typed in, or taken from the Faculty, Subjects or Activities list. Changes reach students straight away
            after you press Save. Answers already collected are never changed.
          </p>
        </div>
      </div>
      <div className="tabs">
        {levelNames(settings).map((l) => (
          <Link key={l.id} href={`/admin/questions?level=${l.id}`} className={l.id === levelId ? "active" : ""}>
            {l.short}
            {settings.forms?.[l.id] ? " •" : ""}
          </Link>
        ))}
      </div>
      <FormEditor
        key={levelId}
        level={level}
        edited={!!settings.forms?.[levelId]}
        departments={departments}
        lists={{ faculty: settings.faculty, subjects: settings.subjects, activities: settings.activities, finalActivities: settings.finalActivities }}
      />
    </>
  );
}
