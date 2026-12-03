import { getDb } from "@/lib/db";
import { settingsChanged } from "@/lib/server/cache";
import { adminGuard, fail, json, readJson } from "@/lib/server/http";
import { cleanList, saveSetting } from "@/lib/server/settings";

export async function PUT(req: Request) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  let body: { faculty?: unknown; subjects?: unknown };
  try {
    body = (await readJson(req, 20_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  const db = await getDb();
  for (const key of ["faculty", "subjects"] as const) {
    if (body[key] === undefined) continue;
    const list = cleanList(body[key]);
    if (!list) return fail(`The ${key} list needs at least one name (and at most 60).`);
    await saveSetting(db, key, list);
  }
  settingsChanged();
  return json({ ok: true });
}
