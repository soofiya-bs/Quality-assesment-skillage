import { adminRoute } from '@/lib/server/api';
import { listAdmins, removeAdmin } from '@/lib/server/auth';

export const DELETE = adminRoute<{ id: string }>(async ({ params, admin }) => {
  await removeAdmin(params.id, admin);
  return { me: admin.id, admins: await listAdmins() };
});
