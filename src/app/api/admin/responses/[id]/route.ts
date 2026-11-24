import { adminRoute } from '@/lib/server/api';
import { deleteResponse, getResponse } from '@/lib/server/responses';

type P = { id: string };

export const GET = adminRoute<P>(({ params }) => getResponse(params.id));
export const DELETE = adminRoute<P>(async ({ params }) => { await deleteResponse(params.id); return { ok: true }; });
