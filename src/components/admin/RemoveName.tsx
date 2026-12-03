"use client";

import { useRouter } from "next/navigation";
import { api } from "./api";

export function RemoveName({ id, name }: { id: number; name: string }) {
  const router = useRouter();
  return (
    <button
      className="btn btn-ghost btn-sm"
      title="Lets this student submit again"
      onClick={async () => {
        if (!confirm(`Remove “${name}” from the list so they can submit again? Their earlier answers are kept.`)) return;
        const res = await api("DELETE", `/api/admin/submissions/${id}`);
        if (res.ok) router.refresh();
        else alert(res.error);
      }}
    >
      Allow resubmit
    </button>
  );
}
