import { getDb } from "@/lib/db";
import { ask, buildDemo, buildScope, cleanHistory, demoAsk } from "@/lib/server/ai";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";
import { aiFail, parseView } from "../shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  let body: { level?: unknown; batch?: unknown; question?: unknown; history?: unknown; demo?: unknown };
  try {
    body = (await readJson(req, 20_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const view = parseView(body);
  if (!view) return fail("Unknown level.");
  const question = typeof body.question === "string" ? body.question.replace(/\s+/g, " ").trim().slice(0, 500) : "";
  if (question.length < 3) return fail("Please type or say a question.");
  try {
    const db = await getDb();
    if (body.demo === true) {
      const reply = await demoAsk(db, await buildDemo(db, view.level), question, cleanHistory(body.history));
      return json({ answer: reply.text, source: reply.source });
    }
    const scope = await buildScope(db, view.level, view.batchId);
    return json({ answer: await ask(db, scope, question, cleanHistory(body.history)) });
  } catch (e) {
    return aiFail(e);
  }
}
