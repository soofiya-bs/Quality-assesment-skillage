import { adminRoute } from '@/lib/server/api';
import { batchCounts } from '@/lib/server/forms';

export const GET = adminRoute(async () => ({ counts: await batchCounts() }));
