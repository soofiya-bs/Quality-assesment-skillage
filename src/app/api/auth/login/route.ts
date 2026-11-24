import { z } from 'zod';
import { publicRoute } from '@/lib/server/api';
import { login } from '@/lib/server/auth';

const Body = z.object({ email: z.string().max(200), password: z.string().max(200) });

export const POST = publicRoute(async ({ body }) => {
  const b = Body.parse(await body());
  await login(b.email, b.password);
  return { ok: true };
});
