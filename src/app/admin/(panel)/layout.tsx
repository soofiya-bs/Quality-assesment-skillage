import { redirect } from 'next/navigation';
import { DraftProvider } from '@/components/admin/DraftContext';
import { Shell } from '@/components/admin/Shell';
import { currentAdmin } from '@/lib/server/auth';
import { getConfig } from '@/lib/server/forms';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect('/admin/login');
  return <DraftProvider initial={await getConfig()}><Shell email={admin.email}>{children}</Shell></DraftProvider>;
}
