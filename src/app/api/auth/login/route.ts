import { login } from "@/lib/server/auth";
import { fail, json, readJson, sameOrigin } from "@/lib/server/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin.", 403);
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await readJson(req, 2_000)) as typeof body;
  } catch {
    return fail("Bad request.");
  }
  if (typeof body.email !== "string" || typeof body.password !== "string" || !body.email || !body.password) {
    return fail("Enter your email and password.");
  }
  const res = await login(body.email, body.password.slice(0, 200));
  return res.ok ? json({ ok: true }) : fail(res.error, res.status);
}
