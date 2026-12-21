import { getDb } from "@/lib/db";
import { submitFeedback } from "@/lib/server/feedback";
import { fail, json, readJson, sameOrigin, today } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin.", 403);
  let body: { batchId?: unknown; level?: unknown; name?: unknown; answers?: unknown; named?: unknown };
  try {
    body = (await readJson(req, 300_000)) as typeof body;
  } catch {
    return fail("Your answers could not be read. Please try again.");
  }
  const db = await getDb();
  const res = await submitFeedback(
    db,
    { batchId: body.batchId, level: body.level, name: body.name, answers: body.answers, named: body.named },
    today(),
  );
  if (!res.ok) return fail(res.error, res.status, res.errors ? { errors: res.errors } : {});
  return json({ ok: true }, 201);
}
