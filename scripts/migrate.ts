import { config } from "dotenv";
import { migrateDb } from "../src/lib/db/migrate";
import { closeDb } from "../src/lib/db";

config({ path: ".env.local" });
config();

migrateDb({
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  log: (m) => console.log(m),
})
  .then(closeDb)
  .catch(async (err) => {
    console.error(err);
    await closeDb().catch(() => {});
    process.exit(1);
  });
