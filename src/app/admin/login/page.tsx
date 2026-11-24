import { redirect } from 'next/navigation';
import { SignIn } from '@/components/admin/SignIn';
import { currentAdmin, setupState } from '@/lib/server/auth';

export default async function Page() {
  if (await currentAdmin()) redirect('/admin/responses');
  const s = await setupState();
  if (s.needed && !s.allowed) return (
    <div className="admin"><div className="login"><div className="card">
      <h1>Set up the first admin</h1>
      <p className="soft">Start the app with <b>npm start</b> and open this page on that computer. On a hosted site, set SETUP_KEY first.</p>
    </div></div></div>
  );
  return <SignIn mode={s.needed ? 'setup' : 'login'} keyRequired={s.keyRequired} />;
}
