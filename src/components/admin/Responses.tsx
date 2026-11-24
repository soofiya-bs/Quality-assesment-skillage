'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/fetch-json';
import type { BatchCount } from '@/lib/form/types';
import { useDraft } from './DraftContext';
import { Head } from './ui';

interface Row { id: string; batch: string; level: string; date: string; submittedAt: string }
interface List { total: number; page: number; pages: number; rows: Row[] }
interface Detail extends Row { sections: { title: string; questions: { text: string; answers: { label: string; value: string }[] }[] }[] }

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const day = (iso: string) => iso.split('-').reverse().join('/');

export function Responses() {
  const { draft } = useDraft();
  const [filter, setFilter] = useState({ batch: '', level: '', page: 1 });
  const [list, setList] = useState<List | null>(null);
  const [counts, setCounts] = useState<BatchCount[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [l, c] = await Promise.all([api<List>(`/api/admin/responses?${new URLSearchParams({ batch: filter.batch, level: filter.level, page: String(filter.page) })}`), api<{ counts: BatchCount[] }>('/api/admin/counts')]);
      setList(l); setCounts(c.counts); setError('');
    } catch (e) { setError((e as Error).message); }
  }, [filter]);
  useEffect(() => {
    void load();
    const t = setInterval(() => { if (!document.hidden) void load(); }, 20_000);
    return () => clearInterval(t);
  }, [load]);

  async function openRow(id: string) {
    try { setDetail(await api<Detail>(`/api/admin/responses/${encodeURIComponent(id)}`)); scrollTo(0, 0); } catch (e) { setError((e as Error).message); }
  }
  async function remove(d: Detail) {
    if (!confirm(`Permanently delete this ${d.level} response from ${d.batch}? This cannot be undone.`)) return;
    try { await api(`/api/admin/responses/${encodeURIComponent(d.id)}`, 'DELETE'); setDetail(null); await load(); } catch (e) { setError((e as Error).message); }
  }

  if (detail) return (
    <>
      <Head title={`${detail.level} · ${detail.batch}`}>Feedback date {day(detail.date)}. Submitted {when(detail.submittedAt)}.</Head>
      {error && <div className="msg" role="alert">{error}</div>}
      <div className="foot" style={{ margin: '0 0 16px' }}>
        <button type="button" className="mini" onClick={() => setDetail(null)}>← All responses</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="mini red" onClick={() => void remove(detail)}>Delete response</button>
      </div>
      {detail.sections.map((s) => (
        <div key={s.title} className="card">
          <h2>{s.title}</h2>
          {s.questions.map((q) => (
            <div key={q.text} className="answer">
              <p>{q.text}</p>
              {q.answers.map((a, i) => <div key={i} className={a.label && a.value.length < 40 ? 'pair' : 'long'}>{a.label && <span className="soft">{a.label}</span>}<b>{a.value}</b></div>)}
            </div>
          ))}
        </div>
      ))}
    </>
  );

  return (
    <>
      <Head title="Responses">New responses appear here within 20 seconds. The Excel workbook has one sheet per batch.</Head>
      {error && <div className="msg" role="alert">{error}</div>}
      <div className="foot" style={{ margin: '0 0 16px' }}>
        <select className="inp auto" aria-label="Batch" value={filter.batch} onChange={(e) => setFilter({ ...filter, batch: e.target.value, page: 1 })}>
          <option value="">All batches</option>{counts.map((c) => <option key={c.key} value={c.key}>{c.name} ({c.total})</option>)}
        </select>
        <select className="inp auto" aria-label="Level" value={filter.level} onChange={(e) => setFilter({ ...filter, level: e.target.value, page: 1 })}>
          <option value="">All levels</option>{draft.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <span style={{ flex: 1 }} />
        <a className="mini" style={{ textDecoration: 'none', color: 'inherit' }} href="/api/admin/backup" download>Download backup</a>
        <a className="btn" style={{ textDecoration: 'none' }} href="/api/admin/export" download>Download Excel</a>
      </div>
      <div className="card">
        {!list ? <p className="soft">Loading…</p> : !list.rows.length ? <p className="soft">{filter.batch || filter.level ? 'No responses match this filter.' : 'No responses yet. They appear here as students submit the form.'}</p> : (
          <>
            <p className="soft">{list.total} {list.total === 1 ? 'response' : 'responses'}</p>
            <div className="scroll"><table>
              <thead><tr><th>Submitted</th><th>Batch</th><th>Level</th><th>Feedback date</th><th /></tr></thead>
              <tbody>{list.rows.map((r) => (
                <tr key={r.id}><td>{when(r.submittedAt)}</td><td><b>{r.batch}</b></td><td>{r.level}</td><td>{day(r.date)}</td>
                  <td><div className="acts"><button type="button" className="mini" onClick={() => void openRow(r.id)}>Read</button></div></td></tr>
              ))}</tbody>
            </table></div>
            {list.pages > 1 && (
              <div className="foot">
                <button type="button" className="mini" disabled={list.page <= 1} onClick={() => setFilter({ ...filter, page: list.page - 1 })}>Newer</button>
                <span className="soft">Page {list.page} of {list.pages}</span>
                <button type="button" className="mini" disabled={list.page >= list.pages} onClick={() => setFilter({ ...filter, page: list.page + 1 })}>Older</button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
