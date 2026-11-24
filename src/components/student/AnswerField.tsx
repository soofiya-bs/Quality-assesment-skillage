'use client';

import { useState } from 'react';
import { FIVE, NA, isNumeric, partColumns } from '@/lib/form/logic';
import type { Answer, Part, Question } from '@/lib/form/types';

export type Raw = Record<string, Answer | boolean | undefined>;
export interface FieldProps {
  q: Question;
  p: Part;
  raw: Raw;
  errors: Record<string, string>;
  set: (changes: Raw) => void;
}

export const domId = (key: string) => `f-${key.replace(/\W/g, '_')}`;
const str = (v: Raw[string]) => (typeof v === 'string' ? v : '');

function Err({ message }: { message?: string }) {
  return message ? <p className="err" role="status">{message}</p> : null;
}
function Legend({ label }: { label?: string }) {
  return <div className="legend"><b>{label}</b><span>1 = lowest · 5 = highest</span></div>;
}

function Pills({ name, label, scale, na, value, onPick }: { name: string; label: string; scale: string[]; na?: string; value: string; onPick: (v: string) => void }) {
  const choices = na ? [...scale, NA] : scale;
  return (
    <div className={isNumeric(scale) ? 'pills' : 'pills words'} style={{ '--w': choices.length } as React.CSSProperties}>
      {choices.map((s) => (
        <label key={s} className={s === NA ? 'pill na' : 'pill'}>
          <input type="radio" name={name} value={s} checked={value === s} aria-label={`${label}: ${s === NA ? na : s}`} onChange={() => onPick(s)} />
          <span>{s === NA ? na : s}</span>
        </label>
      ))}
    </div>
  );
}

function RatingRow({ col, label, scale, na, raw, errors, set }: { col: string; label: string; scale: string[]; na?: string } & Pick<FieldProps, 'raw' | 'errors' | 'set'>) {
  return (
    <fieldset className={`row${!isNumeric(scale) || na ? ' wide' : ''}${errors[col] ? ' miss' : ''}`}>
      <div className="name">{label}</div>
      <Pills name={col} label={label} scale={scale} na={na} value={str(raw[col])} onPick={(v) => set({ [col]: v })} />
    </fieldset>
  );
}

function RatingsNeeded({ keys, errors }: { keys: string[]; errors: Record<string, string> }) {
  const n = keys.filter((k) => errors[k]).length;
  return n ? <Err message={`${n} ${n === 1 ? 'rating is' : 'ratings are'} still needed.`} /> : null;
}

function Grid({ q, p, raw, errors, set }: FieldProps) {
  const [open, setOpen] = useState(0);
  const cols = partColumns(q, p), width = p.cols!.length;
  const people = p.rows!.map((r, i) => ({ ...r, keys: cols.slice(i * width, (i + 1) * width).map((c) => c.key) }));
  const firstMissing = people.findIndex((x) => x.keys.some((k) => errors[k]));
  const [seen, setSeen] = useState(-1);
  // After a failed check, open the first person who still needs ratings.
  if (firstMissing !== seen) { setSeen(firstMissing); if (firstMissing >= 0 && seen === -1) setOpen(firstMissing); }
  return (
    <>
      <Legend label={p.label} />
      {people.map((person, i) => {
        const done = person.keys.filter((k) => raw[k]).length, na = person.keys.every((k) => raw[k] === NA), full = done === width;
        return (
          <details key={person.key} open={open === i} className={`person${full ? ' full' : ''}${person.keys.some((k) => errors[k]) ? ' miss' : ''}`}>
            <summary onClick={(e) => { e.preventDefault(); setOpen(open === i ? -1 : i); }}>
              <span>{person.label}</span>
              <em>{na ? 'Not applicable' : full ? '✓ Rated' : `${done} / ${width} rated`}</em>
            </summary>
            <div className="in">
              {p.rowNa && (
                <button type="button" className="mini" aria-pressed={na} onClick={() => {
                  set(Object.fromEntries(person.keys.map((k) => [k, na ? '' : NA])));
                  if (!na) setOpen(i + 1);
                }}>{p.rowNa}</button>
              )}
              {!na && person.keys.map((k, j) => <RatingRow key={k} col={k} label={p.cols![j].label} scale={FIVE} raw={raw} errors={errors} set={set} />)}
            </div>
          </details>
        );
      })}
      <RatingsNeeded keys={cols.map((c) => c.key)} errors={errors} />
    </>
  );
}

function Choices({ q, p, raw, errors, set }: FieldProps) {
  const key = `${q.id}.${p.k}`, multi = p.type === 'multi';
  const options = p.other ? [...p.options!, p.other] : p.options!;
  const picked = [raw[key] ?? []].flat() as string[];
  const toggle = (o: string, on: boolean) => {
    let v = picked.filter((x) => x !== o);
    if (on) v = o === p.exclusive ? [o] : [...v.filter((x) => x !== p.exclusive), o];
    set({ [key]: options.filter((x) => v.includes(x)) });
  };
  return (
    <>
      <fieldset className={p.scaleStyle ? 'opts scale' : 'opts'} aria-labelledby={`${domId(q.id)}-t`}>
        {options.map((o) => {
          const on = picked.includes(o);
          const full = multi && !on && !!p.maxChoices && picked.length >= p.maxChoices && o !== p.exclusive && picked[0] !== p.exclusive;
          return (
            <label key={o} className="opt">
              <input type={multi ? 'checkbox' : 'radio'} name={key} checked={on} disabled={full} onChange={(e) => (multi ? toggle(o, e.target.checked) : set({ [key]: o }))} />
              <span>{o}</span>
            </label>
          );
        })}
      </fieldset>
      {p.other && picked.includes(p.other) && (
        <div className="other">
          <input className="inp" value={str(raw[`${key}~other`])} maxLength={200} placeholder="Please specify" aria-label={p.other} onChange={(e) => set({ [`${key}~other`]: e.target.value })} />
        </div>
      )}
      <Err message={errors[key]} />
    </>
  );
}

export function AnswerField(props: FieldProps) {
  const { q, p, raw, errors, set } = props;
  const key = `${q.id}.${p.k}`, cols = partColumns(q, p);
  const text = (k: string, more?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input id={domId(k)} className={p.script ? 'inp script' : 'inp'} value={str(raw[k])} maxLength={200} autoComplete="off"
      list={p.suggest ? 'faculty' : undefined} onChange={(e) => set({ [k]: e.target.value })} {...more} />
  );
  const label = p.label && <label className="lbl" htmlFor={domId(key)}>{p.label}</label>;

  switch (p.type) {
    case 'single': case 'multi': return <Choices {...props} />;
    case 'grid': return <Grid {...props} />;
    case 'matrix': return (
      <>
        {isNumeric(p.scale) ? <Legend label={p.label} /> : <div className="legend"><b>{p.label}</b></div>}
        {cols.map((c) => <RatingRow key={c.key} col={c.key} label={c.label} scale={p.scale!} na={p.rowNa} raw={raw} errors={errors} set={set} />)}
        <RatingsNeeded keys={cols.map((c) => c.key)} errors={errors} />
      </>
    );
    case 'list': return (
      <>
        <span className="lbl">{p.label}</span>
        <div className="list">{cols.map((c, i) => <div key={c.key}><span>{i + 1}.</span>{text(c.key, { 'aria-label': c.label })}</div>)}</div>
        <Err message={cols.map((c) => errors[c.key]).find(Boolean)} />
      </>
    );
    case 'subjects': return (
      <>
        <Legend label={p.label} />
        {Array.from({ length: p.count! }, (_, i) => {
          const name = cols[i * 2].key, rate = cols[i * 2 + 1].key;
          return (
            <div key={name}>
              <div className={errors[rate] ? 'row miss' : 'row'}>
                {text(name, { placeholder: `Subject ${i + 1}`, 'aria-label': `Subject ${i + 1} name` })}
                <Pills name={rate} label={`Subject ${i + 1}`} scale={FIVE} value={str(raw[rate])} onPick={(v) => set({ [rate]: v })} />
              </div>
              <Err message={errors[name] ?? errors[rate]} />
            </div>
          );
        })}
      </>
    );
    case 'check': return (
      <>
        <label className="opt">
          <input type="checkbox" checked={raw[key] === 'Agreed'} onChange={(e) => set({ [key]: e.target.checked ? 'Agreed' : '' })} />
          <span>{p.label}</span>
        </label>
        <Err message={errors[key]} />
      </>
    );
    case 'text': return (
      <>
        {label}
        <textarea id={domId(key)} rows={p.lines ?? 3} maxLength={p.maxLength ?? 5000} value={str(raw[key])} aria-label={p.label ? undefined : q.text} onChange={(e) => set({ [key]: e.target.value })} />
        <button type="button" className="mini" onClick={() => set({ [key]: 'None' })}>Nothing to add</button>
        <Err message={errors[key]} />
      </>
    );
    default: return (
      <>
        {label}
        {p.hint && <p className="hint" style={{ margin: '-4px 0 6px' }}>{p.hint}</p>}
        {text(key, { type: p.type === 'date' ? 'date' : 'text', 'aria-label': p.label ? undefined : q.text })}
        <Err message={errors[key]} />
      </>
    );
  }
}
