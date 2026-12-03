"use client";

export async function api(method: string, url: string, body?: unknown): Promise<{ ok: boolean; error?: string; data?: unknown }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 401) {
      window.location.href = "/admin/login";
      return { ok: false, error: "Please sign in again." };
    }
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? "Something went wrong." };
  } catch {
    return { ok: false, error: "No connection. Please try again." };
  }
}
