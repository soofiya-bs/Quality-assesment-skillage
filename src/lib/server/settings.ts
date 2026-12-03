import type { DB } from "../db";
import { settings } from "../db/schema";
import { DEFAULT_FACULTY, DEFAULT_SUBJECTS } from "../form/levels";
import type { FormSettings } from "../form/types";

function strings(v: unknown, fallback: string[]): string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : fallback;
}

export async function getSettings(db: DB): Promise<FormSettings> {
  const rows = await db.select().from(settings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    faculty: strings(map.get("faculty"), DEFAULT_FACULTY),
    subjects: strings(map.get("subjects"), DEFAULT_SUBJECTS),
  };
}

/** Trims, drops blanks and duplicates (case-insensitive), keeps order. */
export function cleanList(v: unknown, max = 60): string[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== "string") return null;
    const s = x.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out.length && out.length <= max ? out : null;
}

export async function saveSetting(db: DB, key: keyof FormSettings, value: string[]) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}
