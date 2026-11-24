import { publicRoute } from '@/lib/server/api';
import { logout } from '@/lib/server/auth';

export const POST = publicRoute(async () => { await logout(); return { ok: true }; });
