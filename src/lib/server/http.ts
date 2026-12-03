import { NextResponse } from "next/server";
import { getAdmin, type Admin } from "./auth";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(error: string, status = 400, extra: Record<string, unknown> = {}) {
  return json({ error, ...extra }, status);
}

/** Rejects cross-site form posts (the cookie is SameSite=Lax too; this is a second lock). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetches from older browsers, curl in tests
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function readJson(req: Request, maxBytes = 200_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("too large");
  return JSON.parse(text);
}

/** For admin API routes. Returns the admin, or a response to send back. */
export async function adminGuard(req: Request): Promise<Admin | Response> {
  if (!sameOrigin(req)) return fail("Bad origin.", 403);
  const admin = await getAdmin();
  return admin ?? fail("Please sign in again.", 401);
}

export function today(): string {
  // Academy is in India: record the date there, not in UTC.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
