import { adminRoute } from '@/lib/server/api';
import { listResponses } from '@/lib/server/responses';

export const GET = adminRoute(({ req }) => {
  const q = new URL(req.url).searchParams;
  return listResponses({ batch: q.get('batch') ?? '', level: q.get('level') ?? '', page: Number(q.get('page')) || 1 });
});
