"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LevelId } from "@/lib/form/types";
import type { BatchRow } from "@/lib/server/admin-data";
import { api } from "./api";

type Props = { batches: BatchRow[]; levels: { id: LevelId; short: string }[] };

export function BatchManager({ batches, levels }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(key);
    setError("");
    const res = await fn();
    setBusy(null);
    if (!res.ok) setError(res.error ?? "Something went wrong.");
    else router.refresh();
    return res.ok;
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await run("add", () => api("POST", "/api/admin/batches", { name }))) setName("");
  }

  const openCount = batches.filter((b) => b.openLevels.length).length;

  function setLevels(id: number, openLevels: LevelId[]) {
    return run(`lvl${id}`, () => api("PATCH", `/api/admin/batches/${id}`, { openLevels }));
  }

  async function setAll(open: boolean) {
    const what = open ? "open all four levels for every batch" : "close every level for every batch";
    if (!confirm(`This will ${what}. Continue?`)) return;
    setBusy("bulk");
    setError("");
    for (const b of batches) {
      const res = await api("PATCH", `/api/admin/batches/${b.id}`, { openLevels: open ? levels.map((l) => l.id) : [] });
      if (!res.ok) {
        setError(res.error ?? "Something went wrong.");
        break;
      }
    }
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="stack">
      <form className="card pad row-form" onSubmit={add}>
        <label className="field grow">
          <span>New batch</span>
          <input type="text" placeholder="e.g. BA-01 (Jan 2026)" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        <button className="btn btn-primary" disabled={!name.trim() || busy === "add"}>
          Add batch
        </button>
      </form>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="card">
        <div className="card-head">
          <h2>All batches</h2>
          <span className="muted">
            {batches.length} batch{batches.length === 1 ? "" : "es"} · {openCount} open
          </span>
          {batches.length > 0 && (
            <span className="bulk">
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy === "bulk"} onClick={() => setAll(true)}>
                Open all levels for every batch
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy === "bulk"} onClick={() => setAll(false)}>
                Close everything
              </button>
            </span>
          )}
        </div>
        {batches.length === 0 ? (
          <p className="pad muted">No batches yet. Add one above.</p>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Department</th>
                  <th>Open for students (click to open or close)</th>
                  {levels.map((l) => (
                    <th key={l.id} className="num">
                      {l.short}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <Link href={`/admin/batches/${b.id}#lists`} className="batch-link" title="Subjects, activities and who has submitted">
                        <strong>{b.name}</strong>
                      </Link>
                      {b.lists && Object.keys(b.lists).length > 0 && <span className="pill pill-own batch-own">own lists</span>}
                    </td>
                    <td>
                      <button
                        className="dept"
                        title="Change department"
                        onClick={() => {
                          const next = prompt(`Department for ${b.name}`, b.department);
                          if (next && next.trim() !== b.department)
                            run(`dep${b.id}`, () => api("PATCH", `/api/admin/batches/${b.id}`, { department: next }));
                        }}
                      >
                        {b.department}
                      </button>
                    </td>
                    <td>
                      <div className="level-toggles" role="group" aria-label={`Open levels for ${b.name}`}>
                        {levels.map((l) => {
                          const on = b.openLevels.includes(l.id);
                          const next = on ? b.openLevels.filter((x) => x !== l.id) : [...b.openLevels, l.id];
                          return (
                            <button
                              key={l.id}
                              type="button"
                              className={`lvl-toggle ${on ? "on" : ""}`}
                              aria-pressed={on}
                              title={`${on ? "Close" : "Open"} ${l.short}`}
                              disabled={busy === `lvl${b.id}`}
                              onClick={() => setLevels(b.id, next)}
                            >
                              {l.short.replace(" Level", "")}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className="lvl-all"
                          disabled={busy === `lvl${b.id}`}
                          onClick={() => setLevels(b.id, b.openLevels.length === levels.length ? [] : levels.map((l) => l.id))}
                        >
                          {b.openLevels.length === levels.length ? "Close all" : "Open all"}
                        </button>
                      </div>
                    </td>
                    {levels.map((l) => (
                      <td key={l.id} className="num">
                        <Link href={`/admin/batches/${b.id}?level=${l.id}`} title="Who has submitted">
                          {b.counts[l.id] ?? 0}
                        </Link>
                      </td>
                    ))}
                    <td className="actions">
                      <Link className="btn btn-ghost btn-sm" href={`/admin/batches/${b.id}#lists`}>
                        Lists
                      </Link>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const next = prompt("Rename batch", b.name);
                          if (next && next.trim() !== b.name) run(`ren${b.id}`, () => api("PATCH", `/api/admin/batches/${b.id}`, { name: next }));
                        }}
                      >
                        Rename
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          if (confirm(`Delete batch “${b.name}”? This only works if it has no feedback yet.`))
                            run(`del${b.id}`, () => api("DELETE", `/api/admin/batches/${b.id}`));
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="pad muted small">Numbers are responses received. Click one to see who has submitted.</p>
      </div>
    </div>
  );
}
