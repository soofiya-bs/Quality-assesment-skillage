import { z } from 'zod';
import { adminRoute } from '@/lib/server/api';
import { getConfig, saveConfig } from '@/lib/server/forms';
import { scheduleWorkbook } from '@/lib/server/workbook-file';

const Body = z.object({ config: z.unknown(), baseVersion: z.number().int() });

export const GET = adminRoute(() => getConfig());
export const PUT = adminRoute(async ({ body, admin }) => {
  const b = Body.parse(await body());
  const saved = await saveConfig(b.config, b.baseVersion, admin.email);
  scheduleWorkbook(); // headings may have changed
  return saved;
});
