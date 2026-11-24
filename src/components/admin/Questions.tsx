'use client';

import { useState } from 'react';
import { FIVE, levelQuestions } from '@/lib/form/logic';
import type { Level, Part, PartType, Question } from '@/lib/form/types';
import { useDraft } from './DraftContext';
import { Add, Arrows, Field, Head, ListEditor, Square, Tick, move, rid } from './ui';

const TYPES: Record<PartType, string> = {
  single: 'Single choice', multi: 'Multiple choice', matrix: 'Rating table', grid: 'Rating grid (each row rated on several points)', text: 'Written answer',
  short: 'Short answer', list: 'List of names', subjects: 'Subject ratings (student enters subjects)', date: 'Date', check: 'Tick box statement',
};
const COLORS = ['#cfe2f3', '#d9ead3', '#fff2cc', '#f4cccc', '#d9d2e9', '#fce5cd'];
const typeName = (t: PartType) => TYPES[t].replace(/ \(.*/, '');

function newPart(type: PartType): Part {
  const p: Part = { k: rid('p'), type }, row = (label: string) => ({ key: rid('r'), label });
  switch (type) {
    case 'single': case 'multi': return { ...p, options: ['Option 1', 'Option 2'] };
    case 'matrix': return { ...p, label: 'Aspects', scale: FIVE, rows: [row('Row 1')] };
    case 'grid': return { ...p, label: 'Name', rows: [row('Row 1')], cols: [row('Point 1')] };
    case 'list': return { ...p, label: 'Name', count: 3 };
    case 'subjects': return { ...p, label: 'Subjects', count: 5 };
    case 'text': return { ...p, lines: 3, maxLength: 5000 };
    case 'date': return { ...p, label: 'Date' };
    default: return p;
  }
}

/** Where a question sits in the form. */
type At = { li: number; si: number; qi: number };

export function Questions() {
  const { draft, update } = useDraft();
  const [levelId, setLevelId] = useState(draft.levels[0].id);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const li = Math.max(0, draft.levels.findIndex((l) => l.id === levelId)), level = draft.levels[li];
  const edit = (f: (l: Level) => void) => update((d) => f(d.levels[li]));

  return (
    <>
      <Head title="Questions">Changes reach students as soon as you save. Answers already collected are never deleted.</Head>
      <div className="chips">
        {draft.levels.map((l) => <button key={l.id} type="button" className={l.closed ? 'shut' : ''} aria-current={l === level ? 'true' : undefined} onClick={() => setLevelId(l.id)}>{l.name}</button>)}
        <Add onClick={() => {
          const id = rid('L');
          update((d) => { d.levels.push({ id, name: `New level ${d.levels.length + 1}`, blurb: '', color: COLORS[d.levels.length % COLORS.length], closed: true, sections: [] }); });
          setLevelId(id);
        }}>Level</Add>
      </div>

      <div className="card">
        <div className="grid2">
          <Field label="Level name" value={level.name} maxLength={60} onChange={(v) => edit((l) => { l.name = v; })} />
          <Field label="Short description" value={level.blurb} maxLength={160} onChange={(v) => edit((l) => { l.blurb = v; })} />
        </div>
        <div className="foot">
          <Tick label="Open to students" on={!level.closed} onChange={(v) => edit((l) => { l.closed = !v; })} />
          <span style={{ flex: 1 }} />
          <button type="button" className="mini" disabled={li === 0} onClick={() => update((d) => move(d.levels, li, -1))}>Move earlier</button>
          <button type="button" className="mini" disabled={li === draft.levels.length - 1} onClick={() => update((d) => move(d.levels, li, 1))}>Move later</button>
          <button type="button" className="mini red" disabled={draft.levels.length < 2} onClick={() => {
            if (!confirm(`Delete “${level.name}” and its ${levelQuestions(level).length} questions from the form? Collected answers are kept.`)) return;
            update((d) => { d.levels.splice(li, 1); });
          }}>Delete level</button>
        </div>
      </div>

      {level.sections.map((s, si) => (
        <div key={si} className="card">
          <div className="secbar">
            <input className="inp" value={s.title} maxLength={120} aria-label="Section title" onChange={(e) => edit((l) => { l.sections[si].title = e.target.value; })} />
            <Arrows i={si} n={level.sections.length} what="section" onMove={(by) => edit((l) => move(l.sections, si, by))} />
            <Square text="✕" label="Delete section" red onClick={() => {
              if (!s.questions.length || confirm(`Delete “${s.title}” and its ${s.questions.length} questions from the form? Collected answers are kept.`)) edit((l) => { l.sections.splice(si, 1); });
            }} />
          </div>
          {s.questions.map((q, qi) => <QuestionRow key={q.id} at={{ li, si, qi }} q={q} n={s.questions.length} open={!!open[q.id]} toggle={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))} />)}
          <div className="foot">
            <Add onClick={() => {
              const id = rid('q'), top = Math.max(0, ...s.questions.map((x) => parseInt(x.n ?? '', 10)).filter(Boolean));
              edit((l) => { l.sections[si].questions.push({ id, n: String(top + 1), text: '', parts: [newPart('text')] }); });
              setOpen((o) => ({ ...o, [id]: true }));
            }}>Question</Add>
            {s.questions.length > 1 && <button type="button" className="mini" onClick={() => edit((l) => { let n = 0; for (const q of l.sections[si].questions) if (!q.off) q.n = String(++n); })}>Renumber from 1</button>}
          </div>
        </div>
      ))}
      <Add onClick={() => edit((l) => { l.sections.push({ title: 'New section', questions: [] }); })}>Section</Add>
    </>
  );
}

function QuestionRow({ at, q, n, open, toggle }: { at: At; q: Question; n: number; open: boolean; toggle: () => void }) {
  const { update } = useDraft();
  const meta = q.parts.map((p) => typeName(p.type) + (p.rowsFrom ? ' of all faculty' : p.options ? ` (${p.options.length} options)` : p.rows?.length ? ` (${p.rows.length} rows)` : '')).join(' + ');
  return (
    <div className={`q${q.off ? ' off' : ''}${open ? ' open' : ''}`}>
      <div className="qhead">
        <span className="qnum">{q.n || '–'}</span>
        <button type="button" className="qmain" aria-expanded={open} onClick={toggle}>
          <span className="qtext">{q.text || 'New question'}</span>
          <span className="qmeta">{meta}{q.optional && ' · Optional'}{q.off && ' · Hidden'}</span>
        </button>
        <div className="acts">
          <Arrows i={at.qi} n={n} what="question" onMove={(by) => update((d) => move(d.levels[at.li].sections[at.si].questions, at.qi, by))} />
          <button type="button" className="mini" onClick={() => update((d) => { const x = d.levels[at.li].sections[at.si].questions[at.qi]; x.off = !x.off; })}>{q.off ? 'Show' : 'Hide'}</button>
          <button type="button" className="mini" onClick={toggle}>{open ? 'Done' : 'Edit'}</button>
        </div>
      </div>
      {open && <QuestionEditor at={at} q={q} />}
    </div>
  );
}

function QuestionEditor({ at, q }: { at: At; q: Question }) {
  const { draft, update } = useDraft();
  const level = draft.levels[at.li], section = level.sections[at.si];
  const edit = (f: (q: Question) => void) => update((d) => f(d.levels[at.li].sections[at.si].questions[at.qi]));
  // Choice questions earlier in the level can make this one "not applicable".
  const all = levelQuestions(level);
  const rules = all.slice(0, all.findIndex((x) => x.id === q.id)).filter((x) => !x.off)
    .flatMap((x) => x.parts.filter((p) => p.options).map((p) => ({ key: `${x.id}.${p.k}`, options: p.options!, text: (x.n ? `${x.n}. ` : '') + x.text })));
  const rule = rules.find((r) => r.key === q.naWhen?.key);

  return (
    <div className="edit">
      <div className="grid2" style={{ gridTemplateColumns: '90px minmax(0,1fr)' }}>
        <Field label="Number" value={q.n} maxLength={6} onChange={(v) => edit((x) => { x.n = v; })} />
        <Field label="Question" value={q.text} lines={2} maxLength={1000} onChange={(v) => edit((x) => { x.text = v; })} />
      </div>
      <Field label="Help text (optional)" value={q.hint} maxLength={300} onChange={(v) => edit((x) => { x.hint = v; })} />
      <div className="ticks">
        <Tick label="Optional" on={q.optional} onChange={(v) => edit((x) => { x.optional = v; })} />
        <Tick label="Offer “Not applicable to me”" on={q.naOk} onChange={(v) => edit((x) => { x.naOk = v; })} />
      </div>
      {rules.length > 0 && (
        <div className="grid2">
          <label className="f"><span>Skip automatically when</span>
            <select className="inp" value={rule ? rule.key : ''} onChange={(e) => { const r = rules.find((y) => y.key === e.target.value); edit((x) => { if (r) x.naWhen = { key: r.key, is: r.options[0] }; else delete x.naWhen; }); }}>
              <option value="">Never</option>
              {rules.map((r) => <option key={r.key} value={r.key}>{r.text.slice(0, 80)}</option>)}
            </select>
          </label>
          {rule && (
            <label className="f"><span>is answered</span>
              <select className="inp" value={q.naWhen!.is} onChange={(e) => edit((x) => { x.naWhen!.is = e.target.value; })}>
                {rule.options.map((o, i) => <option key={i}>{o}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {q.parts.map((p, pi) => <PartEditor key={p.k} at={at} q={q} p={p} pi={pi} />)}
      <div className="foot" style={{ margin: 0 }}>
        <select className="inp auto" aria-label="Add another answer field" value="" onChange={(e) => { const t = e.target.value as PartType; if (t) edit((x) => { x.parts.push(newPart(t)); }); }}>
          <option value="">+ Add another answer field</option>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {level.sections.length > 1 && (
          <select className="inp auto" aria-label="Move to section" value="" onChange={(e) => {
            const to = e.target.value;
            if (to) update((d) => { const s = d.levels[at.li].sections, [x] = s[at.si].questions.splice(at.qi, 1); s[Number(to)].questions.push(x); });
          }}>
            <option value="">Move to section…</option>
            {level.sections.map((s, i) => i !== at.si && <option key={i} value={i}>{s.title}</option>)}
          </select>
        )}
        <span style={{ flex: 1 }} />
        <button type="button" className="mini red" onClick={() => {
          if (confirm('Delete this question from the form? Collected answers are kept. To remove it only for now, use Hide.')) update((d) => { d.levels[at.li].sections[at.si].questions.splice(section.questions.indexOf(q), 1); });
        }}>Delete question</button>
      </div>
    </div>
  );
}

function PartEditor({ at, q, p, pi }: { at: At; q: Question; p: Part; pi: number }) {
  const { update } = useDraft();
  const edit = (f: (p: Part) => void) => update((d) => f(d.levels[at.li].sections[at.si].questions[at.qi].parts[pi]));
  const editQ = (f: (q: Question) => void) => update((d) => f(d.levels[at.li].sections[at.si].questions[at.qi]));
  const key = `${q.id}.${p.k}`;
  const num = (label: string, prop: 'count' | 'lines' | 'maxLength' | 'maxChoices', min: number, max: number) => (
    <Field label={label} type="number" min={min} max={max} value={p[prop]} onChange={(v) => edit((x) => { if (v === '') delete x[prop]; else x[prop] = Number(v); })} />
  );
  const items = (title: string, prop: 'rows' | 'cols') => (
    <ListEditor title={title} values={p[prop]!.map((r) => r.label)} max={120} addLabel={`Add ${title.toLowerCase()}`}
      onChange={(i, v) => edit((x) => { x[prop]![i].label = v; })} onMove={(i, by) => edit((x) => move(x[prop]!, i, by))}
      onRemove={(i) => edit((x) => { x[prop]!.splice(i, 1); })} onAdd={() => edit((x) => { x[prop]!.push({ key: rid('r'), label: '' }); })} />
  );
  const words = (title: string, prop: 'options' | 'scale', addLabel: string, onChange: (i: number, v: string) => void) => (
    <ListEditor title={title} values={p[prop]!} addLabel={addLabel} onChange={onChange} onMove={(i, by) => edit((x) => move(x[prop]!, i, by))}
      onRemove={(i) => edit((x) => { x[prop]!.splice(i, 1); })} onAdd={() => edit((x) => { x[prop]!.push(''); })} />
  );

  return (
    <div className="part">
      <div className="parthead">
        <h3>{typeName(p.type)}</h3>
        {q.parts.length > 1 && (
          <div className="acts">
            <Arrows i={pi} n={q.parts.length} what="answer field" onMove={(by) => editQ((x) => move(x.parts, pi, by))} />
            <Square text="✕" label="Remove this answer field" red onClick={() => { if (confirm('Remove this answer field from the form? Collected answers are kept.')) editQ((x) => { x.parts.splice(pi, 1); }); }} />
          </div>
        )}
      </div>

      {p.options ? (
        <>
          {words('Options', 'options', 'Add option', (i, v) => update((d) => {
            // Renaming an option also updates every rule that mentions it.
            const l = d.levels[at.li], x = l.sections[at.si].questions[at.qi].parts[pi], old = x.options![i];
            x.options![i] = v;
            if (x.exclusive === old) x.exclusive = v;
            for (const y of levelQuestions(l)) for (const c of [y.naWhen, ...y.parts.map((z) => z.optionalWhen)]) if (c?.key === key && c.is === old) c.is = v;
          }))}
          <div className="grid2">
            <Field label="“Other” option with a text box (leave empty for none)" value={p.other} maxLength={60} placeholder="e.g. Other" onChange={(v) => edit((x) => { if (v) x.other = v; else delete x.other; })} />
            {p.type === 'multi' && num('Most answers allowed (empty for no limit)', 'maxChoices', 1, 40)}
          </div>
          {p.type === 'multi' ? (
            <label className="f"><span>Option that cannot be combined with others</span>
              <select className="inp" value={p.exclusive ?? ''} onChange={(e) => edit((x) => { if (e.target.value) x.exclusive = e.target.value; else delete x.exclusive; })}>
                <option value="">None</option>{p.options.map((o, i) => <option key={i}>{o}</option>)}
              </select>
            </label>
          ) : <Tick label="Show as a five-step scale (needs exactly 5 options)" on={p.scaleStyle} onChange={(v) => edit((x) => { x.scaleStyle = v; })} />}
        </>
      ) : p.type === 'check'
        ? <Field label="Statement to tick" value={p.label} lines={3} maxLength={600} onChange={(v) => edit((x) => { x.label = v; })} />
        : <Field label="Label" value={p.label} maxLength={200} onChange={(v) => edit((x) => { x.label = v; })} />}

      {(p.type === 'matrix' || p.type === 'grid') && (
        <>
          <Tick label="Use the faculty list as rows" on={p.rowsFrom === 'faculty'} onChange={(v) => edit((x) => { if (v) { x.rowsFrom = 'faculty'; delete x.rows; } else { delete x.rowsFrom; x.rows = [{ key: rid('r'), label: 'Row 1' }]; } })} />
          {p.rows && items('Row', 'rows')}
          {p.type === 'grid' && items('Rating point', 'cols')}
          {p.type === 'matrix' && <Tick label="Rate from 1 to 5" on={p.scale![0] === '1'} onChange={(v) => edit((x) => { x.scale = v ? [...FIVE] : ['Poor', 'Good', 'Excellent']; })} />}
          {p.type === 'matrix' && p.scale![0] !== '1' && words('Scale', 'scale', 'Add step', (i, v) => edit((x) => { x.scale![i] = v; }))}
          <Field label="Button for “not applicable” rows (leave empty for none)" value={p.rowNa} maxLength={40} placeholder="e.g. Not attended" onChange={(v) => edit((x) => { if (v) x.rowNa = v; else delete x.rowNa; })} />
        </>
      )}
      {(p.type === 'list' || p.type === 'subjects') && num('Number of lines', 'count', 1, 15)}
      {p.type === 'text' && <div className="grid2">{num('Box height (lines)', 'lines', 2, 20)}{num('Longest answer (characters)', 'maxLength', 100, 20000)}</div>}
      {p.type === 'short' && <Field label="Help text" value={p.hint} maxLength={200} onChange={(v) => edit((x) => { x.hint = v; })} />}
      {(p.type === 'short' || p.type === 'list') && <Tick label="Suggest faculty names" on={p.suggest} onChange={(v) => edit((x) => { x.suggest = v; })} />}
    </div>
  );
}
