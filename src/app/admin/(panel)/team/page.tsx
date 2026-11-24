import { redirect } from 'next/navigation';
import { Team } from '@/components/admin/Team';
import { currentAdmin, listAdmins } from '@/lib/server/auth';

export default async function Page() {
  const me = await currentAdmin();
  if (!me) redirect('/admin/login');
  return <Team initial={{ me: me.id, admins: await listAdmins() }} />;
}
