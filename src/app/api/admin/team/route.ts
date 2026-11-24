import { adminRoute } from '@/lib/server/api';
import { NewAdmin, addAdmin, listAdmins } from '@/lib/server/auth';

export const GET = adminRoute(async ({ admin }) => ({ me: admin.id, admins: await listAdmins() }));
export const POST = adminRoute(async ({ body, admin }) => {
  await addAdmin(NewAdmin.parse(await body()));
  return { me: admin.id, admins: await listAdmins() };
});
