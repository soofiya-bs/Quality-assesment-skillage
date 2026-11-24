import { publicRoute } from '@/lib/server/api';
import { getPublicForm } from '@/lib/server/forms';

export const dynamic = 'force-dynamic';
export const GET = publicRoute(() => getPublicForm());
