// Adds batches (closed by default). Existing ones are skipped.
// Usage: npx tsx scripts/add-batches.ts "BAHM-14" "DM-13" ...
// Uses DATABASE_URL if set (the online database), otherwise the local one.
import { config } from "dotenv";
import { closeDb, getDb } from "../src/lib/db";
import { cleanBatchName, createBatch } from "../src/lib/server/admin-data";

config({ path: ".env.local" });
config();

const names = process.argv.slice(2);
if (!names.length) {
  console.error('Give batch names, e.g. npx tsx scripts/add-batches.ts "BAHM-14" "DM-13"');
  process.exit(1);
}

const db = await getDb();
for (const raw of names) {
  const name = cleanBatchName(raw);
  if (!name) continue;
  const res = await createBatch(db, name);
  console.log("error" in res ? `skipped  ${name} (already exists)` : `added    ${name}`);
}
await closeDb();
