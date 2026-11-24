'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/fetch-json';
import { batchKey, cleanBatch, slug } from '@/lib/form/logic';
import type { BatchCount } from '@/lib/form/types';
import { useDraft } from './DraftContext';
import { Add, Arrows, Field, Head, ListEditor, Square, Tick, move, rid } from './ui';

export function FacultyPage() {
  const { draft, update } = useDraft();
  const [fresh, setFresh] = useState<string[]>([]); // keys added here get a readable key from their name
  return (
    <>
      <Head title="Faculty">This list fills every faculty rating table and the name suggestions. Untick someone to hide them; renaming keeps their earlier ratings together.</Head>
      <div className="card">
        <ListEditor title="Faculty name" values={draft.faculty.map((f) => f.name)} max={80} addLabel="Add faculty"
          onChange={(i, v) => {
            const old = draft.faculty[i].key, s = slug(v).slice(0, 50);
            const key = fresh.includes(old) && s && !draft.faculty.some((f) => f.key === s) ? s : old;
            if (key !== old) setFresh((x) => x.map((k) => (k === old ? key : k)));
            update((d) => { d.faculty[i].name = v; d.faculty[i].key = key; });
          }}
          onMove={(i, by) => update((d) => move(d.faculty, i, by))} onRemove={(i) => update((d) => { d.faculty.splice(i, 1); })}
          onAdd={() => { const key = rid('f'); setFresh((x) => [...x, key]); update((d) => { d.faculty.push({ key, name: '', off: false }); }); }}
          extra={(i) => <Tick label="Shown" on={!draft.faculty[i].off} onChange={(v) => update((d) => { d.faculty[i].off = !v; })} />} />
      </div>
    </>
  );
}

const byLevel = (c?: BatchCount) => Object.entries(c?.byLevel ?? {}).map(([k, v]) => `${k}: ${v}`).join(', ') || 'None yet';

export function BatchesPage({ initialCounts }: { initialCounts: BatchCount[] }) {
  const { draft, update } = useDraft();
  const [counts, setCounts] = useState(initialCounts);
  const [name, setName] = useState(''), [error, setError] = useState(''), [copied, setCopied] = useState('');
  useEffect(() => {
    const load = () => api<{ counts: BatchCount[] }>('/api/admin/counts').then((r) => setCounts(r.counts), () => {});
    void load();
    const t = setInterval(() => { if (!document.hidden) void load(); }, 20_000);
    return () => clearInterval(t);
  }, []);
  const listed = new Set(draft.batches.map((b) => batchKey(b.name)));
  const unlisted = counts.filter((c) => !listed.has(c.key));
  function add(raw: string) {
    const clean = cleanBatch(raw);
    if (!batchKey(clean)) return setError('Enter a batch name.');
    if (listed.has(batchKey(clean))) return setError(`“${clean}” is already in the list.`);
    setError(''); setName('');
    update((d) => { d.batches.push({ name: clean, open: true }); });
  }
  async function copy(batch: string) {
    const link = `${location.origin}/?batch=${encodeURIComponent(batch)}`;
    try { await navigator.clipboard.writeText(link); setCopied(batch); } catch { prompt('Copy this link:', link); }
  }
  return (
    <>
      <Head title="Batches">Students can only choose batches that are open here. Each batch has its own sheet in the Excel workbook.</Head>
      {!draft.batches.length && <div className="note">No batches are listed, so students type their batch name. Add one to switch to a fixed list.</div>}
      <div className="card">
        <form className="item" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); add(name); }}>
          <input className="inp" value={name} maxLength={31} placeholder="e.g. BA-01" aria-label="New batch name" onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="mini add">+ Add batch</button>
        </form>
        {error && <div className="msg" role="alert">{error}</div>}
        {draft.batches.length > 0 && (
          <div className="scroll"><table>
            <thead><tr><th>Batch</th><th>Open</th><th>Responses</th><th>By level</th><th /></tr></thead>
            <tbody>{draft.batches.map((b, i) => {
              const c = counts.find((x) => x.key === batchKey(b.name));
              return (
                <tr key={b.name}>
                  <td><b>{b.name}</b></td>
                  <td><input type="checkbox" className="box" checked={b.open} aria-label={`${b.name} open`} onChange={(e) => update((d) => { d.batches[i].open = e.target.checked; })} /></td>
                  <td>{c?.total ?? 0}</td>
                  <td className="soft">{byLevel(c)}</td>
                  <td><div className="acts">
                    <button type="button" className="mini" onClick={() => void copy(b.name)}>{copied === b.name ? 'Copied' : 'Copy link'}</button>
                    <Arrows i={i} n={draft.batches.length} what="batch" onMove={(by) => update((d) => move(d.batches, i, by))} />
                    <Square text="✕" label="Remove batch" red onClick={() => { if (confirm(`Remove “${b.name}” from the list? Its responses are kept.`)) update((d) => { d.batches.splice(i, 1); }); }} />
                  </div></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
      {unlisted.length > 0 && (
        <div className="card">
          <h2>Batches with responses, not in the list</h2>
          <div className="items" style={{ marginTop: 12 }}>
            {unlisted.map((c) => <div key={c.key} className="item"><b>{c.name}</b><span className="soft" style={{ flex: 1 }}>{c.total} {c.total === 1 ? 'response' : 'responses'}. {byLevel(c)}</span><Add onClick={() => add(c.name)}>Add to list</Add></div>)}
          </div>
        </div>
      )}
    </>
  );
}

export function SettingsPage() {
  const { draft: { settings: s }, update } = useDraft();
  return (
    <>
      <Head title="Form settings">The opening page students see.</Head>
      <div className="card items" style={{ gap: 16 }}>
        <Tick label="Form is open" on={s.open} onChange={(v) => update((d) => { d.settings.open = v; })} />
        <Field label="Form title" value={s.title} maxLength={80} onChange={(v) => update((d) => { d.settings.title = v; })} />
        <Field label="Introduction" value={s.intro} lines={3} maxLength={500} onChange={(v) => update((d) => { d.settings.intro = v; })} />
        <Field label="Message when the form is closed" value={s.closedMessage} lines={2} maxLength={300} onChange={(v) => update((d) => { d.settings.closedMessage = v; })} />
      </div>
    </>
  );
}
