"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "./api";

type Header = { key: string; header: string; section: string };
type SheetRow = { id: string; n: number; batch: string; student: string | null; date: string; cells: (string | number | null)[] };

export function Sheet({ headers, rows }: { headers: Header[]; rows: SheetRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) => r.student?.toLowerCase().includes(t) || r.cells.some((c) => c !== null && String(c).toLowerCase().includes(t)));
  }, [q, rows]);

  // Section bands above the headers.
  const bands: { section: string; span: number }[] = [];
  for (const h of headers) {
    const last = bands[bands.length - 1];
    if (last && last.section === h.section) last.span++;
    else bands.push({ section: h.section, span: 1 });
  }

  async function remove(id: string, n: number) {
    if (!confirm(`Delete response #${n}? This cannot be undone.`)) return;
    const res = await api("DELETE", `/api/admin/responses/${id}`);
    if (res.ok) router.refresh();
    else alert(res.error);
  }

  const detail = open ? rows.find((r) => r.id === open) : null;

  return (
    <div className="card sheet-card">
      <div className="card-head">
        <h2>
          Sheet <span className="muted">· {rows.length} response{rows.length === 1 ? "" : "s"}</span>
        </h2>
        <input type="text" className="sheet-search" placeholder="Search names and answers…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {rows.length === 0 ? (
        <p className="pad muted">No responses for this level yet.</p>
      ) : (
        <div className="sheet-scroll">
          <table className="sheet">
            <thead>
              <tr className="bands">
                <th className="sticky-col" colSpan={4} />
                {bands.map((b, i) => (
                  <th key={i} colSpan={b.span}>
                    {b.section}
                  </th>
                ))}
              </tr>
              <tr>
                <th className="sticky-col c-n">#</th>
                <th>Student</th>
                <th>Date</th>
                <th>Batch</th>
                {headers.map((h) => (
                  <th key={h.key} title={h.header}>
                    <span className="clamp">{h.header}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="sticky-col c-n">
                    <button className="link" onClick={() => setOpen(r.id)} title="Open this response">
                      {r.n}
                    </button>
                  </td>
                  <td className="nowrap">
                    {r.student ? (
                      <button className="link" onClick={() => setOpen(r.id)} title="Open this student’s feedback">
                        {r.student}
                      </button>
                    ) : (
                      <span className="muted" title="Given while the form was anonymous">Anonymous</span>
                    )}
                  </td>
                  <td className="nowrap">{r.date}</td>
                  <td className="nowrap">{r.batch}</td>
                  {r.cells.map((c, i) => (
                    <td key={i} className={typeof c === "number" ? `num score s${c}` : ""} title={typeof c === "string" && c.length > 60 ? c : undefined}>
                      {c === null ? <span className="empty">–</span> : typeof c === "string" ? <span className="clamp">{c}</span> : c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <div className="drawer-bg" onClick={() => setOpen(null)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Response ${detail.n}`}>
            <div className="drawer-head">
              <h3>
                {detail.student ?? "Anonymous"} <span className="muted">· Response #{detail.n} · {detail.batch} · {detail.date}</span>
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setOpen(null)}>
                Close
              </button>
            </div>
            <dl className="detail">
              {headers.map((h, i) =>
                detail.cells[i] === null ? null : (
                  <div key={h.key}>
                    <dt>{h.header}</dt>
                    <dd>{detail.cells[i]}</dd>
                  </div>
                ),
              )}
            </dl>
            <button className="btn btn-danger btn-sm" onClick={() => remove(detail.id, detail.n)}>
              Delete this response
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
