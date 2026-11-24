import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { FormError } from '../form/clean';
import { AuthError, currentAdmin, type Admin } from './auth';
import { ConflictError } from './forms';

const MAX_BODY = 2_000_000;

/** Other websites open in the same browser must not be able to use an admin's session. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site';
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}

async function readJson(req: Request): Promise<unknown> {
  if (!/^application\/json/.test(req.headers.get('content-type') ?? '')) throw new FormError('Send JSON.');
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) throw new FormError('This is too large.');
  const text = await req.text();
  if (text.length > MAX_BODY) throw new FormError('This is too large.');
  try { return JSON.parse(text); } catch { throw new FormError('This could not be read.'); }
}

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function run(req: Request, work: () => Promise<object | Response>): Promise<Response> {
  try {
    if (req.method !== 'GET' && !sameOrigin(req)) return reply(403, { error: 'Not allowed.' });
    const result = await work();
    return result instanceof Response ? result : reply(200, result);
  } catch (e) {
    if (e instanceof ZodError) return reply(400, { error: e.issues[0]?.message ?? 'Check the form.' });
    if (e instanceof AuthError || e instanceof FormError) return reply(400, { error: e.message });
    if (e instanceof ConflictError) return reply(409, { error: e.message });
    console.error(e);
    return reply(500, { error: 'Something went wrong. Please try again.' });
  }
}

type Ctx<P> = { params: Promise<P> };

export const publicRoute = <P = object>(work: (a: { req: Request; params: P; body: () => Promise<unknown> }) => Promise<object | Response>) =>
  (req: Request, ctx: Ctx<P>) => run(req, async () => work({ req, params: await ctx.params, body: () => readJson(req) }));

export const adminRoute = <P = object>(work: (a: { req: Request; params: P; body: () => Promise<unknown>; admin: Admin }) => Promise<object | Response>) =>
  (req: Request, ctx: Ctx<P>) => run(req, async () => {
    const admin = await currentAdmin();
    if (!admin) return reply(401, { error: 'Your session has ended. Sign in again.' });
    return work({ req, params: await ctx.params, body: () => readJson(req), admin });
  });
