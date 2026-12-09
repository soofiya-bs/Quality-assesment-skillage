/**
 * Cached reads for the student side. Every student loads the open-batch list and
 * the form settings, but these change only when the admin edits them, so they are
 * kept in the Next.js data cache and cleared by the admin routes that change them.
 * The timed refresh is only a safety net.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { getDb } from "../db";
import { openBatches, type OpenBatch } from "./feedback";
import { getSettings } from "./settings";
import type { FormSettings } from "../form/types";
import { DEFAULT_ACTIVITIES, DEFAULT_FACULTY, DEFAULT_FINAL_ACTIVITIES, DEFAULT_SUBJECTS } from "../form/levels";

const DEFAULT_SETTINGS: FormSettings = {
  faculty: DEFAULT_FACULTY,
  subjects: DEFAULT_SUBJECTS,
  activities: DEFAULT_ACTIVITIES,
  finalActivities: DEFAULT_FINAL_ACTIVITIES,
};

export const BATCHES_TAG = "open-batches";
export const SETTINGS_TAG = "form-settings";
const SAFETY_NET = 600; // seconds

/**
 * Bump when the shape of a cached value changes. Vercel keeps this cache across deploys, so an
 * old entry would otherwise be served to the new code.
 */
const CACHE_VERSION = "v2";

export const cachedOpenBatches = unstable_cache(async () => openBatches(await getDb()), [`open-batches-${CACHE_VERSION}`], {
  tags: [BATCHES_TAG],
  revalidate: SAFETY_NET,
});

const cachedSettingsRaw = unstable_cache(async () => getSettings(await getDb()), [`form-settings-${CACHE_VERSION}`], {
  tags: [SETTINGS_TAG],
  revalidate: SAFETY_NET,
});

/** Cached settings, with every list filled in even if a cached entry is from an older version. */
export async function cachedSettings(): Promise<FormSettings> {
  return { ...DEFAULT_SETTINGS, ...(await cachedSettingsRaw()) };
}

export async function cachedOpenBatch(id: unknown): Promise<OpenBatch | null> {
  if (typeof id !== "number" || !Number.isInteger(id)) return null;
  return (await cachedOpenBatches()).find((b) => b.id === id) ?? null;
}

/** Call after the admin adds, renames, deletes a batch or opens/closes levels. */
export function batchesChanged() {
  revalidateTag(BATCHES_TAG, { expire: 0 });
}

/** Call after the admin saves the faculty or subject lists. */
export function settingsChanged() {
  revalidateTag(SETTINGS_TAG, { expire: 0 });
}
