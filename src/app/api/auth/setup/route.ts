import { z } from 'zod';
import { publicRoute } from '@/lib/server/api';
import { NewAdmin, createFirstAdmin } from '@/lib/server/auth';

const Body = NewAdmin.extend({ setupKey: z.string().max(500).default('') });

export const POST = publicRoute(async ({ body }) => {
  const { setupKey, ...input } = Body.parse(await body());
  await createFirstAdmin(input, setupKey);
  return { ok: true };
});
