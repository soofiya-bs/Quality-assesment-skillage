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
      <div className="two-col">
        <ListEditor
          field="faculty"
          title="Faculty"
          help="Used in the faculty rating tables and the faculty name lists. One name per line."
          initial={s.faculty}
        />
        <ListEditor
          field="subjects"
          title="Subjects (Progress Level)"
          help="The rows of “How would you rate the syllabus coverage of each subject so far?”. One per line."
          initial={s.subjects}
        />
      </div>
      <PasswordForm />
    </>
  );
}
