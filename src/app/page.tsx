import { StudentApp } from "@/components/student/StudentApp";
import { getDb } from "@/lib/db";
import { openBatches } from "@/lib/server/feedback";

export const dynamic = "force-dynamic";

export default async function Home() {
  const batches = await openBatches(await getDb());
  return <StudentApp batches={batches} />;
}
