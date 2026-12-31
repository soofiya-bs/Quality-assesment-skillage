"use client";

import { useRouter } from "next/navigation";

export function ReportFilter({ batches, value, level }: { batches: { id: number; name: string }[]; value: number; level: string }) {
  const router = useRouter();
  return (
    <label className="filter">
      <span>Batch</span>
      <select value={value} onChange={(e) => router.push(`/admin/reports?batch=${e.target.value}&level=${level}`)}>
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
}
