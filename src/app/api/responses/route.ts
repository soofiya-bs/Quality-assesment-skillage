import { publicRoute } from '@/lib/server/api';
import { allowSubmission } from '@/lib/server/rate-limit';
import { submitFeedback } from '@/lib/server/submit';

export const POST = publicRoute(async ({ req, body }) => (allowSubmission(req) ? submitFeedback(await body())
  : Response.json({ error: 'The server is very busy. Please try again in a few minutes.' }, { status: 429 })));
