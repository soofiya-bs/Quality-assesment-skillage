import { redirect } from 'next/navigation';
import { BatchesPage } from '@/components/admin/Lists';
import { currentAdmin } from '@/lib/server/auth';
import { batchCounts } from '@/lib/server/forms';

export default async function Page() {
  if (!(await currentAdmin())) redirect('/admin/login');
  return <BatchesPage initialCounts={await batchCounts()} />;
}
