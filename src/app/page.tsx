import { StudentApp } from "@/components/student/StudentApp";
import { cachedOpenBatches } from "@/lib/server/cache";

// Served as a static page from Vercel's CDN. Rebuilt when the admin changes a
// batch (cache tag), or at most every 10 minutes as a safety net.
export const revalidate = 600;

export default async function Home() {
  const batches = await cachedOpenBatches();
  return <StudentApp batches={batches} />;
}
