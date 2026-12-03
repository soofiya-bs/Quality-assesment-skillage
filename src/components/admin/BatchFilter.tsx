"use client";

import { useRouter } from "next/navigation";

export function BatchFilter({ batches, value, level }: { batches: { id: number; name: string }[]; value?: number; level: string }) {
  const router = useRouter();
  return (
    <label className="filter">
      <span>Batch</span>
      <select
        value={value ?? ""}
        onChange={(e) => router.push(`/admin/responses?level=${level}${e.target.value ? `&batch=${e.target.value}` : ""}`)}
      >
        <option value="">All batches</option>
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
}
