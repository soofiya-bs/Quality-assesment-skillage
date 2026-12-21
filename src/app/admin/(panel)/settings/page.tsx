import { requireAdmin } from "@/lib/server/auth";
import { ListEditor, PasswordForm } from "@/components/admin/SettingsForms";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/server/settings";

export default async function SettingsPage() {
  // Checked here as well as in the layout: Next.js renders a page alongside its layout,
  // so a layout-only check would still let the page's data into the response.
  await requireAdmin();
  const s = await getSettings(await getDb());
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">Changes reach students straight away. Answers already collected are never changed.</p>
        </div>
      </div>
      <h2 className="section-title">Default lists</h2>
      <p className="muted">
        Every batch uses these unless you give it its own list: Batches → click the batch name → Subjects & activities.
        Renaming or removing an entry later never deletes answers already given; they still show in the analysis.
      </p>
      <div className="two-col">
        <ListEditor
          field="subjects"
          noun="Subject"
          title="Subjects (Progress Level)"
          help="The rows of “How would you rate the syllabus coverage of each subject so far?”."
          initial={s.subjects}
        />
        <ListEditor
          field="activities"
          noun="Activity"
          title="Activities (Progress Level)"
          help="Used in “Which activities have you attended?”, the skills table and “Which activity helped most?”."
          initial={s.activities}
        />
        <ListEditor
          field="finalActivities"
          noun="Activity"
          title="Activities & programmes (Final Level)"
          help="The rows of “How would you evaluate the following activities and programmes?”."
          initial={s.finalActivities}
        />
        <ListEditor
          field="faculty"
          noun="Faculty member"
          title="Faculty"
          help="Used in the faculty rating tables and the faculty name lists. A batch can have its own list on its page."
          initial={s.faculty}
        />
      </div>
      <PasswordForm />
    </>
  );
}
