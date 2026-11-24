import { z } from 'zod';
import { adminRoute } from '@/lib/server/api';
import { Password, changePassword } from '@/lib/server/auth';

const Body = z.object({ current: z.string().max(200), next: Password });

export const POST = adminRoute(async ({ body, admin }) => {
  const b = Body.parse(await body());
  await changePassword(admin, b.current, b.next);
  return { ok: true };
});
