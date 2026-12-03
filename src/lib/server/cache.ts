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

export const BATCHES_TAG = "open-batches";
export const SETTINGS_TAG = "form-settings";
const SAFETY_NET = 600; // seconds

export const cachedOpenBatches = unstable_cache(async () => openBatches(await getDb()), ["open-batches-v1"], {
  tags: [BATCHES_TAG],
  revalidate: SAFETY_NET,
});

export const cachedSettings = unstable_cache(async () => getSettings(await getDb()), ["form-settings-v1"], {
  tags: [SETTINGS_TAG],
  revalidate: SAFETY_NET,
});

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
