import { logout } from "@/lib/server/auth";
import { fail, json, sameOrigin } from "@/lib/server/http";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin.", 403);
  await logout();
  return json({ ok: true });
}
