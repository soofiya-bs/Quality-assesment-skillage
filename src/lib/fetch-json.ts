export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Like api(), but waits and tries again when the connection or server fails. Only for requests that are safe to repeat. */
export async function apiRetry<T>(path: string, method: string, body: unknown, onWait: () => void): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try { return await api<T>(path, method, body); } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (attempt >= 4 || (status !== 0 && status !== 429 && status < 500)) throw e;
      onWait();
      await new Promise((r) => setTimeout(r, attempt * 2000 + Math.random() * 2000));
    }
  }
}

/** Calls one of this app's API routes. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
  } catch { throw new ApiError('No connection to the server.', 0); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Please try again.', res.status);
  return data as T;
}
