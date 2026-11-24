'use client';

import { useRef } from 'react';

export const rid = (prefix: string) => prefix + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
export function move<T>(arr: T[], i: number, by: number) { arr.splice(i + by, 0, arr.splice(i, 1)[0]); }

export function Head({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="head"><h1>{title}</h1><p className="soft">{children}</p></div>;
}

export function Field({ label, value, onChange, lines, ...rest }: { label: string; value?: string | number; onChange: (v: string) => void; lines?: number }
  & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <label className="f"><span>{label}</span>
      {lines
        ? <textarea className="inp" rows={lines} maxLength={rest.maxLength} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        : <input className="inp" {...rest} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

export function Tick({ label, on, onChange }: { label: string; on?: boolean; onChange: (v: boolean) => void }) {
  return <label className="tick"><input type="checkbox" checked={!!on} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function Square({ text, label, red, ...rest }: { text: string; label: string; red?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={red ? 'mini sq red' : 'mini sq'} aria-label={label} title={label} {...rest}>{text}</button>;
}

export function Arrows({ i, n, what, onMove }: { i: number; n: number; what: string; onMove: (by: number) => void }) {
  return (
    <>
      <Square text="↑" label={`Move ${what} up`} disabled={i === 0} onClick={() => onMove(-1)} />
      <Square text="↓" label={`Move ${what} down`} disabled={i === n - 1} onClick={() => onMove(1)} />
    </>
  );
}

export function Add({ children, onClick }: { children: string; onClick: () => void }) {
  return <button type="button" className="mini add" onClick={onClick}>+ {children}</button>;
}

/** An editable list of short texts. */
export function ListEditor({ title, values, addLabel, max = 200, onChange, onMove, onRemove, onAdd, extra }: {
  title: string; values: string[]; addLabel: string; max?: number;
  onChange: (i: number, v: string) => void; onMove: (i: number, by: number) => void; onRemove: (i: number) => void; onAdd: () => void; extra?: (i: number) => React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div className="items" ref={box}>
      <div className="soft">{title}</div>
      {values.map((v, i) => (
        <div key={i} className="item">
          <input className="inp" value={v} maxLength={max} aria-label={`${title} ${i + 1}`} onChange={(e) => onChange(i, e.target.value)} />
          {extra?.(i)}
          <Arrows i={i} n={values.length} what="item" onMove={(by) => onMove(i, by)} />
          <Square text="✕" label="Remove" red onClick={() => onRemove(i)} />
        </div>
      ))}
      <div><Add onClick={() => { onAdd(); setTimeout(() => [...(box.current?.querySelectorAll<HTMLInputElement>('.item > .inp') ?? [])].at(-1)?.focus()); }}>{addLabel}</Add></div>
    </div>
  );
}
