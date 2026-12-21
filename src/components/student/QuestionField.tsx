"use client";

import { gridColumns, optionLabel } from "@/lib/form/levels";
import type { Answers, FormSettings, ResolvedQuestion } from "@/lib/form/types";
import { NAME_SUFFIX, OTHER_SUFFIX, SKIP } from "@/lib/form/validate";

type Props = {
  q: ResolvedQuestion;
  answers: Answers;
  set: (key: string, value: unknown) => void;
  error?: string;
  settings: FormSettings;
};

export function QuestionField({ q, answers, set, error, settings }: Props) {
  const v = answers[q.id];
  const labelId = `${q.id}-label`;

  return (
    <fieldset className={`q ${error ? "q-error" : ""}`} id={`q-${q.id}`} aria-labelledby={labelId}>
      <legend id={labelId} className="q-label">
        {q.no && <span className="q-no">{q.no}.</span>}
        <span>
          {q.label}
          {q.required && <span className="req" aria-label="required"> *</span>}
        </span>
      </legend>
      {q.hint && <p className="q-hint">{q.hint}</p>}

      {q.type === "single" && (
        <>
          {q.display === "scale" ? (
            <div className="scale" role="radiogroup" aria-labelledby={labelId}>
              {q.options.map((o) => (
                <label key={o} className={`scale-step ${v === o ? "on" : ""}`}>
                  <input type="radio" name={q.id} checked={v === o} onChange={() => set(q.id, o)} />
                  <span className="scale-dot" aria-hidden />
                  <span className="scale-text">{optionLabel(q, o)}</span>
                </label>
              ))}
            </div>
          ) : (
            <div className="options" role="radiogroup" aria-labelledby={labelId}>
              {[...q.options, ...(q.other ? [q.other] : [])].map((o) => (
                <label key={o} className={`option ${v === o ? "on" : ""}`}>
                  <input type="radio" name={q.id} checked={v === o} onChange={() => set(q.id, o)} />
                  <span>{optionLabel(q, o)}</span>
                </label>
              ))}
            </div>
          )}
          {q.other && v === q.other && (
            <OtherBox id={q.id} answers={answers} set={set} />
          )}
        </>
      )}

      {q.type === "multi" && (
        <MultiField q={q} answers={answers} set={set} />
      )}

      {q.type === "grid" && (
        <div className="grid-q">
          {q.nameField && (
            <label className="name-field">
              <span>{q.nameField.label}</span>
              {q.nameField.source === "faculty" ? (
                <select
                  value={(answers[q.id + NAME_SUFFIX] as string) ?? ""}
                  onChange={(e) => set(q.id + NAME_SUFFIX, e.target.value)}
                >
                  <option value="">Choose…</option>
                  {settings.faculty.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  maxLength={200}
                  value={(answers[q.id + NAME_SUFFIX] as string) ?? ""}
                  onChange={(e) => set(q.id + NAME_SUFFIX, e.target.value)}
                />
              )}
            </label>
          )}
          <GridRows q={q} answers={answers} set={set} />
        </div>
      )}

      {q.type === "matrix" && <MatrixField q={q} answers={answers} set={set} />}

      {q.type === "text" && (
        <TextField
          value={(v as string) ?? ""}
          lines={q.lines ?? 3}
          max={q.maxLength ?? 4000}
          min={q.minLength}
          onChange={(t) => set(q.id, t)}
          labelId={labelId}
        />
      )}

      {q.type === "names" && (
        <ol className="names">
          {Array.from({ length: q.count }, (_, i) => {
            const list = Array.isArray(v) ? (v as string[]) : [];
            const update = (val: string) => {
              const next = Array.from({ length: q.count }, (_, j) => list[j] ?? "");
              next[i] = val;
              set(q.id, next);
            };
            return (
              <li key={i}>
                {q.source === "faculty" ? (
                  <select value={list[i] ?? ""} onChange={(e) => update(e.target.value)} aria-label={`${q.itemLabel ?? "Name"} ${i + 1}`}>
                    <option value="">{q.itemLabel ? `${q.itemLabel} ${i + 1}` : "Choose…"}</option>
                    {settings.faculty.map((f) => (
                      <option key={f} disabled={list.includes(f) && list[i] !== f}>
                        {f}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    maxLength={200}
                    value={list[i] ?? ""}
                    onChange={(e) => update(e.target.value)}
                    aria-label={`Name ${i + 1}`}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      {q.type === "pledge" && (
        <label className={`pledge ${v === true ? "on" : ""}`}>
          <input type="checkbox" checked={v === true} onChange={(e) => set(q.id, e.target.checked)} />
          <span>{q.text}</span>
        </label>
      )}

      {error && (
        <p className="q-err" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function OtherBox({ id, answers, set }: { id: string; answers: Answers; set: Props["set"] }) {
  return (
    <input
      className="other-input"
      type="text"
      placeholder="Please specify"
      maxLength={200}
      autoFocus
      value={(answers[id + OTHER_SUFFIX] as string) ?? ""}
      onChange={(e) => set(id + OTHER_SUFFIX, e.target.value)}
    />
  );
}

function MultiField({ q, answers, set }: { q: Extract<ResolvedQuestion, { type: "multi" }>; answers: Answers; set: Props["set"] }) {
  const picked = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
  const all = [...q.options, ...(q.other ? [q.other] : [])];
  const toggle = (o: string, on: boolean) => {
    let next = on ? [...picked, o] : picked.filter((p) => p !== o);
    if (on && q.exclusive?.includes(o)) next = [o];
    else if (on) next = next.filter((p) => !q.exclusive?.includes(p));
    set(q.id, all.filter((x) => next.includes(x)));
  };
  const full = !!q.max && picked.length >= q.max;
  return (
    <>
      <div className="options">
        {all.map((o) => {
          const on = picked.includes(o);
          return (
            <label key={o} className={`option check ${on ? "on" : ""} ${full && !on ? "off" : ""}`}>
              <input type="checkbox" checked={on} disabled={full && !on} onChange={(e) => toggle(o, e.target.checked)} />
              <span>{o}</span>
            </label>
          );
        })}
      </div>
      {q.max && <p className="q-count">{picked.length} of {q.max} chosen</p>}
      {q.other && picked.includes(q.other) && <OtherBox id={q.id} answers={answers} set={set} />}
    </>
  );
}

function Chips({
  name,
  labels,
  value,
  onPick,
  na,
}: {
  name: string;
  labels: string[];
  value: number | undefined;
  onPick: (n: number) => void;
  na?: string;
}) {
  const numeric = labels.every((l) => /^\d$/.test(l));
  return (
    <div className={`chips ${numeric ? "chips-num" : "chips-text"}`} role="radiogroup" aria-label={name}>
      {labels.map((l, i) => (
        <label key={l} className={`chip ${value === i + 1 ? "on" : ""}`}>
          <input type="radio" name={name} checked={value === i + 1} onChange={() => onPick(i + 1)} />
          <span>{l}</span>
        </label>
      ))}
      {na && (
        <label className={`chip chip-na ${value === 0 ? "on" : ""}`}>
          <input type="radio" name={name} checked={value === 0} onChange={() => onPick(0)} />
          <span>{na}</span>
        </label>
      )}
    </div>
  );
}

function GridRows({ q, answers, set }: { q: Extract<ResolvedQuestion, { type: "grid" }>; answers: Answers; set: Props["set"] }) {
  const cols = gridColumns(q);
  const val = (answers[q.id] as Record<string, number>) ?? {};
  const numeric = cols.every((c) => /^\d$/.test(c));
  return (
    <div className="grid-rows">
      {numeric && <p className="scale-key">1 = lowest · 5 = highest</p>}
      {q.rows.map((row) => (
        <div key={row} className={`grid-row ${val[row] !== undefined ? "done" : ""}`}>
          <span className="grid-row-label">{row}</span>
          <Chips
            name={`${q.id}-${row}`}
            labels={cols}
            value={val[row]}
            na={q.naLabel}
            onPick={(n) => set(q.id, { ...val, [row]: n })}
          />
        </div>
      ))}
    </div>
  );
}

function MatrixField({ q, answers, set }: { q: Extract<ResolvedQuestion, { type: "matrix" }>; answers: Answers; set: Props["set"] }) {
  const val = (answers[q.id] as Record<string, Record<string, number> | typeof SKIP>) ?? {};
  // Faculty: the student picks who taught them, and rates only those. Everyone else is stored as skipped.
  const pick = q.rowsFrom === "faculty" && !!q.skipLabel;
  const chosen = (row: string) => val[row] !== undefined && val[row] !== SKIP;
  const togglePick = (row: string) =>
    set(q.id, {
      ...Object.fromEntries(q.rows.map((r) => [r, val[r] ?? SKIP])),
      [row]: chosen(row) ? SKIP : {},
    });
  const rows = pick ? q.rows.filter(chosen) : q.rows;
  return (
    <div className="matrix">
      {pick && (
        <div className="pick" role="group" aria-label="Faculty who taught you">
          <p className="pick-title">Select the faculty who taught you</p>
          <div className="pick-list">
            {q.rows.map((row) => (
              <button key={row} type="button" className={`pick-chip ${chosen(row) ? "on" : ""}`} aria-pressed={chosen(row)} onClick={() => togglePick(row)}>
                {chosen(row) ? "✓ " : ""}
                {row}
              </button>
            ))}
          </div>
        </div>
      )}
      {rows.length > 0 && <p className="scale-key">1 = lowest · 5 = highest</p>}
      {rows.map((row) => {
        const cell = val[row];
        const skipped = cell === SKIP;
        const scores = cell && cell !== SKIP ? cell : {};
        const done = skipped || q.columns.every((c) => scores[c] !== undefined);
        return (
          <div key={row} className={`matrix-card ${done ? "done" : ""} ${skipped ? "skipped" : ""}`}>
            <div className="matrix-head">
              <strong>{row}</strong>
              {q.skipLabel && !pick && (
                <label className="skip">
                  <input
                    type="checkbox"
                    checked={skipped}
                    onChange={(e) => set(q.id, { ...val, [row]: e.target.checked ? SKIP : {} })}
                  />
                  <span>{q.skipLabel}</span>
                </label>
              )}
            </div>
            {!skipped && (
              <div className="matrix-cells">
                {q.columns.map((col) => (
                  <div key={col} className="matrix-cell">
                    <span>{col}</span>
                    <Chips
                      name={`${q.id}-${row}-${col}`}
                      labels={["1", "2", "3", "4", "5"]}
                      value={scores[col]}
                      onPick={(n) => set(q.id, { ...val, [row]: { ...scores, [col]: n } })}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TextField({
  value,
  lines,
  max,
  min,
  onChange,
  labelId,
}: {
  value: string;
  lines: number;
  max: number;
  min?: number;
  onChange: (t: string) => void;
  labelId: string;
}) {
  return (
    <div className="text-q">
      <textarea
        rows={Math.min(lines, 8)}
        maxLength={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-labelledby={labelId}
        placeholder="Write your answer"
      />
      {min ? (
        <span className={`text-min ${value.trim().length >= min ? "text-min-ok" : ""}`}>
          {value.trim().length} / {min} characters minimum
        </span>
      ) : null}
      {value.length > max * 0.8 && (
        <span className="text-count">
          {value.length} / {max}
        </span>
      )}
    </div>
  );
}
