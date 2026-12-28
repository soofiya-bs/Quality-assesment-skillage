"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { forDepartment, gridColumns, optionLabel } from "@/lib/form/levels";
import { MAX_SCORE, NEW_KINDS, newQuestion, optionsEditable, type Choice, type NewKind } from "@/lib/form/edit";
import type { Level, Question, RowSource } from "@/lib/form/types";
import { api } from "./api";
import { ItemsEditor } from "./SettingsForms";

/** `choices` holds a rating question's choices while they are being edited (see `applyChoices`). */
type EditQ = Question & { kind?: NewKind; choices?: Choice[] };
type Lists = Record<RowSource, string[]>;
/** The lists from Settings, and a way to save one from inside a question. Returns an error message, or null. */
const ListsContext = createContext<{ lists: Lists; saveList: (key: RowSource, items: string[]) => Promise<string | null> }>({
  lists: { faculty: [], subjects: [], activities: [], finalActivities: [] },
  saveList: async () => "Not available.",
});
type EditSection = { title: string; questions: EditQ[] };

const LIST_NAMES: Record<RowSource, string> = {
  subjects: "Subjects",
  activities: "Activities (Progress Level)",
  finalActivities: "Activities & programmes (Final Level)",
  faculty: "Faculty",
};

const TYPE_NAMES: Record<Question["type"], string> = {
  single: "One choice",
  multi: "Several choices",
  grid: "Rating table",
  matrix: "Rating table",
  text: "Written answer",
  names: "Names",
  pledge: "Tick box",
};

function typeName(q: Question) {
  if (q.type === "single" && q.display === "scale") return "Rating";
  return TYPE_NAMES[q.type];
}

const newId = () => `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function FormEditor({
  level,
  edited,
  departments,
  lists: savedLists,
}: {
  level: Level;
  /** The default lists from Settings, shown under questions that use them. */
  lists: Lists;
  /** Whether the admin has changed this level before (otherwise it is the paper form). */
  edited: boolean;
  departments: string[];
}) {
  const router = useRouter();
  const initial = useMemo<EditSection[]>(() => structuredClone(level.sections) as EditSection[], [level]);
  const [sections, setSections] = useState<EditSection[]>(initial);
  const [names, setNames] = useState({ title: level.title, short: level.short });
  const [open, setOpen] = useState<Set<string>>(new Set());
  /** "all", "common" (shown to everyone) or a department name (what that department's students see). */
  const [view, setView] = useState<string>("all");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [lists, setLists] = useState<Lists>(savedLists);
  useEffect(() => setLists(savedLists), [savedLists]);
  // The page isn't reloaded after this, so unsaved question edits stay as they are.
  const saveList = async (key: RowSource, items: string[]) => {
    const res = await api("PUT", "/api/admin/settings", { [key]: items });
    if (!res.ok) return res.error ?? "Could not save.";
    setLists((l) => ({ ...l, [key]: items }));
    return null;
  };
  const dirty =
    JSON.stringify(sections) !== JSON.stringify(initial) || names.title !== level.title || names.short !== level.short;

  useEffect(() => {
    setSections(initial);
    setNames({ title: level.title, short: level.short });
  }, [initial, level]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const all = sections.flatMap((s) => s.questions);
  const byId = new Map(all.map((q) => [q.id, q]));
  const visible = (q: EditQ) => (view === "all" ? true : view === "common" ? !q.departments?.length : forDepartment(q, view));
  const shown = all.filter(visible);

  /** Sets who sees several questions at once (empty = everyone). */
  const setDepsFor = (ids: Set<string>, deps: string[]) =>
    change(
      sections.map((s) => ({
        ...s,
        questions: s.questions.map((q) => {
          if (!ids.has(q.id)) return q;
          const y = { ...q } as EditQ;
          if (deps.length) y.departments = deps;
          else delete y.departments;
          return y;
        }),
      })),
    );

  const change = (next: EditSection[]) => {
    setSections(next);
    setMsg(null);
  };
  const updateQ = (id: string, fn: (q: EditQ) => EditQ) =>
    change(sections.map((s) => ({ ...s, questions: s.questions.map((q) => (q.id === id ? fn(q) : q)) })));

  /** Renaming a choice also updates follow-up questions that wait for that choice. */
  const setOptions = (id: string, next: string[]) => {
    const prev = byId.get(id);
    const before = prev && "options" in prev ? prev.options : [];
    const renamed = new Map<string, string>();
    if (before.length === next.length) before.forEach((o, i) => o !== next[i] && renamed.set(o, next[i]));
    change(
      sections.map((s) => ({
        ...s,
        questions: s.questions.map((q) => {
          if (q.id === id) return { ...q, options: next } as EditQ;
          if (q.showIf?.q === id) {
            const si = { ...q.showIf };
            if (si.equals && renamed.has(si.equals)) si.equals = renamed.get(si.equals);
            if (si.notEquals && renamed.has(si.notEquals)) si.notEquals = renamed.get(si.notEquals);
            return { ...q, showIf: si };
          }
          return q;
        }),
      })),
    );
  };

  /** Moves a question one place; at the edge of a section it moves into the next section. */
  const moveQ = (si: number, qi: number, d: -1 | 1) => {
    const next = sections.map((s) => ({ ...s, questions: [...s.questions] }));
    const qs = next[si].questions;
    const t = qi + d;
    if (t >= 0 && t < qs.length) [qs[qi], qs[t]] = [qs[t], qs[qi]];
    else {
      const [q] = qs.splice(qi, 1);
      if (d === -1 && si > 0) next[si - 1].questions.push(q);
      else if (d === 1 && si < next.length - 1) next[si + 1].questions.unshift(q);
      else return;
    }
    change(next);
  };

  const removeQ = (id: string) => {
    const q = byId.get(id)!;
    const followers = all.filter((x) => x.showIf?.q === id);
    const extra = followers.length ? `\n\n${followers.length} follow-up question(s) depend on it and will then be shown to everyone.` : "";
    if (!confirm(`Delete “${q.label || "this question"}”?\n\nStudents won’t see it any more. Answers already given to it stay saved and still show in the sheet and analysis.${extra}`)) return;
    change(sections.map((s) => ({ ...s, questions: s.questions.filter((x) => x.id !== id) })));
  };

  const addQ = (si: number, kind: NewKind) => {
    const id = newId();
    const q = { ...newQuestion(kind, id), kind } as EditQ;
    // Added while looking at one department: the question is for that department.
    if (view !== "all" && view !== "common") q.departments = [view];
    change(sections.map((s, i) => (i === si ? { ...s, questions: [...s.questions, q] } : s)));
    setOpen(new Set(open).add(id));
  };

  const moveS = (si: number, d: -1 | 1) => {
    const next = [...sections];
    [next[si], next[si + d]] = [next[si + d], next[si]];
    change(next);
  };

  async function save() {
    if (!names.title.trim() || !names.short.trim()) {
      setMsg({ ok: false, text: "The level needs a title and a short name." });
      return;
    }
    const empty = all.find((q) => !q.label.trim());
    if (empty) {
      setOpen(new Set(open).add(empty.id));
      setMsg({ ok: false, text: "A question has no text yet." });
      return;
    }
    setBusy(true);
    const res = await api("PUT", `/api/admin/forms/${level.id}`, { ...names, sections });
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: "Saved. Students see the new questions straight away." } : { ok: false, text: res.error ?? "Could not save." });
    if (res.ok) router.refresh();
  }

  async function reset() {
    if (!confirm(`Put ${level.short} back to the original paper form? All your changes to this level's questions will be removed.`)) return;
    setBusy(true);
    const res = await api("DELETE", `/api/admin/forms/${level.id}`);
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: "Back to the paper form." } : { ok: false, text: res.error ?? "Could not reset." });
    if (res.ok) router.refresh();
  }

  const toggle = (id: string) => {
    const n = new Set(open);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setOpen(n);
  };

  return (
    <ListsContext value={{ lists, saveList }}>
    <div className="form-editor">
      <div className="fe-bar">
        <span className="muted small">
          {all.length} questions · {all.filter((q) => q.required).length} required
          {edited ? " · edited" : " · paper form"}
        </span>
        <span className="fe-bar-actions">
          {msg && <span className={msg.ok ? "ok-text" : "err-text"}>{msg.text}</span>}
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen(open.size ? new Set() : new Set(all.map((q) => q.id)))}>
            {open.size ? "Close all" : "Open all"}
          </button>
          {dirty && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                change(initial);
                setNames({ title: level.title, short: level.short });
              }}
              disabled={busy}
            >
              Undo changes
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={save} disabled={busy || !dirty}>
            Save
          </button>
        </span>
      </div>

      <div className="fe-view">
        <span className="muted small">Show:</span>
        <div className="tabs tabs-sm">
          {[
            { id: "all", label: `All questions (${all.length})` },
            { id: "common", label: `For everyone (${all.filter((q) => !q.departments?.length).length})` },
            ...departments.map((d) => ({ id: d, label: `${d} sees (${all.filter((q) => forDepartment(q, d)).length})` })),
          ].map((t) => (
            <button key={t.id} type="button" className={view === t.id ? "active" : ""} onClick={() => setView(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {view !== "all" && view !== "common" && (
        <p className="muted small fe-view-note">
          This is the form {view} students get: questions for everyone plus questions for {view} only. Questions you add
          here are for {view} only.
        </p>
      )}

      <div className="fe-bulk">
        <label className="fe-check">
          <input
            type="checkbox"
            checked={shown.length > 0 && shown.every((q) => picked.has(q.id))}
            onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((q) => q.id)) : new Set())}
          />
          Select all shown
        </label>
        {picked.size > 0 && (
          <>
            <span className="small">
              <strong>{picked.size}</strong> selected · who sees them:
            </span>
            <button className="btn btn-ghost btn-sm" onClick={() => setDepsFor(picked, [])}>
              Everyone
            </button>
            {departments.map((d) => (
              <button key={d} className="btn btn-ghost btn-sm" onClick={() => setDepsFor(picked, [d])}>
                {d} only
              </button>
            ))}
            <button className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>
              Clear selection
            </button>
          </>
        )}
      </div>

      <div className="card pad fe-names">
        <label className="fe-field">
          <span>Level title (the heading students see on the form)</span>
          <input
            type="text"
            maxLength={120}
            value={names.title}
            onChange={(e) => {
              setNames({ ...names, title: e.target.value });
              setMsg(null);
            }}
          />
        </label>
        <label className="fe-field">
          <span>Short name (tabs, level picker, Excel and analysis)</span>
          <input
            type="text"
            maxLength={40}
            value={names.short}
            onChange={(e) => {
              setNames({ ...names, short: e.target.value });
              setMsg(null);
            }}
          />
        </label>
      </div>

      {sections.map((s, si) => (
        <section key={si} className="fe-section card pad">
          <div className="fe-section-head">
            <input
              className="fe-section-title"
              value={s.title}
              maxLength={120}
              aria-label={`Section ${si + 1} title`}
              onChange={(e) => change(sections.map((x, i) => (i === si ? { ...x, title: e.target.value } : x)))}
            />
            <button className="icon-btn" disabled={si === 0} onClick={() => moveS(si, -1)} title="Move section up" aria-label="Move section up">
              ↑
            </button>
            <button
              className="icon-btn"
              disabled={si === sections.length - 1}
              onClick={() => moveS(si, 1)}
              title="Move section down"
              aria-label="Move section down"
            >
              ↓
            </button>
            <button
              className="icon-btn danger"
              disabled={sections.length === 1}
              title="Delete section"
              aria-label={`Delete section ${s.title}`}
              onClick={() => {
                if (s.questions.length && !confirm(`Delete the section “${s.title}” and its ${s.questions.length} question(s)?`)) return;
                change(sections.filter((_, i) => i !== si));
              }}
            >
              ✕
            </button>
          </div>

          {s.questions.length === 0 && <p className="muted small">No questions in this section yet.</p>}
          {s.questions.length > 0 && !s.questions.some(visible) && <p className="muted small">No questions shown here for this view.</p>}
          <ol className="fe-questions">
            {s.questions.map((q, qi) =>
              !visible(q) ? null : (
              <QuestionCard
                picked={picked.has(q.id)}
                togglePick={() => {
                  const n = new Set(picked);
                  if (n.has(q.id)) n.delete(q.id);
                  else n.add(q.id);
                  setPicked(n);
                }}
                key={q.id}
                q={q}
                open={open.has(q.id)}
                toggle={() => toggle(q.id)}
                first={si === 0 && qi === 0}
                last={si === sections.length - 1 && qi === s.questions.length - 1}
                move={(d) => moveQ(si, qi, d)}
                remove={() => removeQ(q.id)}
                update={(fn) => updateQ(q.id, fn)}
                setOptions={(o) => setOptions(q.id, o)}
                before={all.slice(0, all.findIndex((x) => x.id === q.id))}
                departments={departments}
                lists={lists}
              />
              ),
            )}
          </ol>

          <div className="fe-add">
            <span className="muted small">Add a question:</span>
            {NEW_KINDS.map((k) => (
              <button key={k.kind} className="btn btn-ghost btn-sm" onClick={() => addQ(si, k.kind)}>
                + {k.label}
              </button>
            ))}
          </div>
        </section>
      ))}

      <div className="fe-foot">
        <button className="btn btn-ghost btn-sm" onClick={() => change([...sections, { title: "New section", questions: [] }])}>
          + Add section
        </button>
        {edited && (
          <button className="btn btn-ghost btn-sm" onClick={reset} disabled={busy}>
            Reset to the paper form
          </button>
        )}
      </div>
    </div>
    </ListsContext>
  );
}

function QuestionCard({
  picked,
  togglePick,
  q,
  open,
  toggle,
  first,
  last,
  move,
  remove,
  update,
  setOptions,
  before,
  departments,
  lists,
}: {
  picked: boolean;
  togglePick: () => void;
  q: EditQ;
  open: boolean;
  toggle: () => void;
  first: boolean;
  last: boolean;
  move: (d: -1 | 1) => void;
  remove: () => void;
  update: (fn: (q: EditQ) => EditQ) => void;
  setOptions: (o: string[]) => void;
  /** The questions above this one: a follow-up can depend on any of them. */
  before: EditQ[];
  departments: string[];
  lists: Lists;
}) {
  const deps = q.departments ?? [];
  const setDeps = (next: string[]) =>
    update((x) => {
      const y = { ...x } as EditQ;
      if (next.length) y.departments = next;
      else delete y.departments;
      return y;
    });

  return (
    <li className={`fe-q ${open ? "open" : ""}`}>
      <div className="fe-q-head">
        <input type="checkbox" className="fe-pick" checked={picked} onChange={togglePick} aria-label={`Select ${q.label || "new question"}`} />
        <button className="fe-q-toggle" onClick={toggle} aria-expanded={open}>
          <span className="fe-q-no">{q.no ? `${q.no}.` : "–"}</span>
          <span className="fe-q-label">{q.label || <em className="muted">New question – click to write it</em>}</span>
        </button>
        <span className="fe-tags">
          <span className="pill">{typeName(q)}</span>
          {!q.required && <span className="pill">Optional</span>}
          {q.type === "text" && q.minLength ? <span className="pill">Min {q.minLength} chars</span> : null}
          {deps.length > 0 && <span className="pill pill-own">{deps.length === 1 ? deps[0] : `${deps.length} departments`} only</span>}
          {q.showIf && <span className="pill">Follow-up</span>}
        </span>
        <span className="fe-q-actions">
          <button className="icon-btn" disabled={first} onClick={() => move(-1)} title="Move up" aria-label="Move up">
            ↑
          </button>
          <button className="icon-btn" disabled={last} onClick={() => move(1)} title="Move down" aria-label="Move down">
            ↓
          </button>
          <button className="icon-btn danger" onClick={remove} title="Delete question" aria-label={`Delete question ${q.label}`}>
            ✕
          </button>
        </span>
      </div>

      {open && (
        <div className="fe-q-body">
          <label className="fe-field">
            <span>Question</span>
            <textarea rows={2} maxLength={1000} value={q.label} onChange={(e) => update((x) => ({ ...x, label: e.target.value }))} />
          </label>
          <label className="fe-field">
            <span>Help text (optional, shown under the question)</span>
            <input type="text" maxLength={500} value={q.hint ?? ""} onChange={(e) => update((x) => ({ ...x, hint: e.target.value }))} />
          </label>

          <div className="fe-row">
            <label className="fe-check">
              <input type="checkbox" checked={!!q.required} onChange={(e) => update((x) => ({ ...x, required: e.target.checked }))} />
              Required
            </label>
            {q.type === "text" && (
              <span className="fe-min">
                <label className="fe-check">
                  <input
                    type="checkbox"
                    checked={!!q.minLength}
                    onChange={(e) =>
                      update((x) => {
                        const y = { ...x } as EditQ & { minLength?: number };
                        if (e.target.checked) y.minLength = 20;
                        else delete y.minLength;
                        return y;
                      })
                    }
                  />
                  Minimum characters
                </label>
                {q.minLength ? (
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    value={q.minLength}
                    aria-label="Minimum characters"
                    onChange={(e) => update((x) => ({ ...x, minLength: Math.max(1, Math.min(2000, Math.round(Number(e.target.value) || 1))) }) as EditQ)}
                  />
                ) : null}
              </span>
            )}
          </div>

          <fieldset className="fe-deps">
            <legend>Who sees it</legend>
            <label className="fe-check">
              <input type="checkbox" checked={deps.length === 0} onChange={() => setDeps([])} />
              All departments
            </label>
            {departments.map((d) => (
              <label key={d} className="fe-check">
                <input
                  type="checkbox"
                  checked={deps.includes(d)}
                  onChange={(e) => setDeps(e.target.checked ? [...deps, d] : deps.filter((x) => x !== d))}
                />
                {d} only
              </label>
            ))}
          </fieldset>

          <FollowUp q={q} before={before} update={update} />

          {optionsEditable(q) && (
            <Source
              title="Answer choices"
              noun="Choice"
              from={q.optionsFrom}
              items={q.options}
              lists={lists}
              setFrom={(f) =>
                update((x) => {
                  const y = { ...x } as EditQ & { optionsFrom?: RowSource; options: string[] };
                  if (f) y.optionsFrom = f;
                  else {
                    if (y.optionsFrom) y.options = [...lists[y.optionsFrom]];
                    delete y.optionsFrom;
                  }
                  return y;
                })
              }
              setItems={setOptions}
            />
          )}
          {(q.type === "grid" || q.type === "matrix") && (
            <Source
              title={q.type === "matrix" && q.rows === "faculty" ? "Who is rated" : "Rows to rate"}
              noun="Row"
              from={typeof q.rows === "string" ? q.rows : undefined}
              items={typeof q.rows === "string" ? lists[q.rows] : q.rows}
              lists={lists}
              setFrom={(f) => update((x) => ({ ...x, rows: f ?? (typeof (x as { rows: unknown }).rows === "string" ? [...lists[(x as { rows: RowSource }).rows]] : (x as { rows: string[] }).rows) }) as EditQ)}
              setItems={(rows) => update((x) => ({ ...x, rows }) as EditQ)}
            />
          )}
          <Details q={q} update={update} />
        </div>
      )}
    </li>
  );
}


/** "Show this question only when an earlier one-choice question has a certain answer." */
function FollowUp({ q, before, update }: { q: EditQ; before: EditQ[]; update: (fn: (q: EditQ) => EditQ) => void }) {
  const parents = before.filter((p): p is Extract<EditQ, { type: "single" }> => p.type === "single");
  const parent = parents.find((p) => p.id === q.showIf?.q);
  if (!parents.length && !q.showIf) return null;
  const not = q.showIf?.notEquals !== undefined;
  const want = q.showIf?.notEquals ?? q.showIf?.equals ?? "";
  const setShow = (id: string, isNot: boolean, answer: string) =>
    update((x) => ({ ...x, showIf: { q: id, ...(isNot ? { notEquals: answer } : { equals: answer }) } }) as EditQ);
  return (
    <div className="fe-field">
      <span>When to show it</span>
      <div className="fe-pair">
        <select
          aria-label="When to show it"
          value={q.showIf ? q.showIf.q : ""}
          onChange={(e) => {
            const p = parents.find((x) => x.id === e.target.value);
            if (p) setShow(p.id, false, p.options[0]);
            else
              update((x) => {
                const { showIf: _s, ...rest } = x;
                return rest as EditQ;
              });
          }}
        >
          <option value="">Always</option>
          {q.showIf && !parent && <option value={q.showIf.q}>Only after a question that is now below this one</option>}
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              Only after: {p.label.length > 60 ? p.label.slice(0, 57) + "…" : p.label}
            </option>
          ))}
        </select>
        {parent && (
          <>
            <select aria-label="Condition" value={not ? "not" : "is"} onChange={(e) => setShow(parent.id, e.target.value === "not", want)}>
              <option value="is">is answered</option>
              <option value="not">is answered anything but</option>
            </select>
            <select aria-label="Answer" value={want} onChange={(e) => setShow(parent.id, not, e.target.value)}>
              {[...parent.options, ...(parent.other ? [parent.other] : [])].map((o) => (
                <option key={o} value={o}>
                  {optionLabel(parent, o)}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    </div>
  );
}

/** Renames a fixed number of labels (a rating scale), keeping their order and scores. */
function LabelsEditor({ title, items, setItems }: { title: string; items: string[]; setItems: (next: string[]) => void }) {
  return (
    <div className="fe-field">
      <span>{title}</span>
      <div className="fe-labels">
        {items.map((it, i) => (
          <input key={i} type="text" maxLength={120} value={it} aria-label={`${title} ${i + 1}`} onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
      </div>
    </div>
  );
}

/** A setting that is switched on with a tick box and then has its own wording. */
function OptionalText({ label, value, fallback, onChange }: { label: string; value?: string; fallback: string; onChange: (v: string | undefined) => void }) {
  return (
    <div className="fe-pair">
      <label className="fe-check">
        <input type="checkbox" checked={value !== undefined} onChange={(e) => onChange(e.target.checked ? fallback : undefined)} />
        {label}
      </label>
      {value !== undefined && <input type="text" maxLength={60} value={value} aria-label={`${label}: wording`} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

/** The settings that belong to one type of question. */
function Details({ q, update }: { q: EditQ; update: (fn: (q: EditQ) => EditQ) => void }) {
  const patch = (p: Record<string, unknown>) => update((x) => ({ ...x, ...p }) as EditQ);
  switch (q.type) {
    case "single":
      return q.scores ? (
        <ScoredChoices q={q} update={update} />
      ) : (
        <OptionalText label="Add a choice with a text box" value={q.other} fallback="Other" onChange={(other) => patch({ other })} />
      );
    case "multi":
      return (
        <>
          <OptionalText label="Add a choice with a text box" value={q.other} fallback="Other" onChange={(other) => patch({ other })} />
          <div className="fe-pair">
            <label className="fe-check">
              <input type="checkbox" checked={q.max !== undefined} onChange={(e) => patch({ max: e.target.checked ? 3 : undefined })} />
              Limit how many they can choose
            </label>
            {q.max !== undefined && <NumberBox label="Most choices allowed" value={q.max} max={60} onChange={(max) => patch({ max })} />}
          </div>
        </>
      );
    case "grid":
      return (
        <>
          <LabelsEditor title="Score labels, lowest to highest" items={gridColumns(q)} setItems={(columns) => patch({ columns })} />
          <OptionalText label="Let students mark a row as not applicable" value={q.naLabel} fallback="Not applicable" onChange={(naLabel) => patch({ naLabel })} />
          <div className="fe-field">
            <span>Ask who the ratings are about</span>
            <div className="fe-pair">
              <select
                aria-label="Ask who the ratings are about"
                value={!q.nameField ? "none" : q.nameField.source ?? "typed"}
                onChange={(e) => {
                  const v = e.target.value;
                  patch({
                    nameField:
                      v === "none" ? undefined : { label: q.nameField?.label ?? (v === "faculty" ? "Faculty Name" : "Name"), ...(v === "faculty" ? { source: "faculty" } : {}) },
                  });
                }}
              >
                <option value="none">Don’t ask</option>
                <option value="faculty">Choose from the faculty list</option>
                <option value="typed">Type a name</option>
              </select>
            </div>
            {q.nameField?.source === "faculty" && <ListPanel from="faculty" />}
          </div>
          {q.nameField && (
            <label className="fe-field">
              <span>Heading students see above the {q.nameField.source === "faculty" ? "faculty dropdown" : "name box"} (not a faculty name)</span>
              <input type="text" maxLength={80} value={q.nameField.label} onChange={(e) => patch({ nameField: { ...q.nameField, label: e.target.value } })} />
            </label>
          )}
        </>
      );
    case "matrix":
      return (
        <>
          <div className="fe-field">
            <span>What to rate from 1 to 5</span>
            <ItemsEditor items={q.columns} setItems={(columns) => patch({ columns })} noun="Item" />
          </div>
          {q.rows === "faculty" && q.skipLabel ? (
            <p className="muted small">Students choose the faculty who taught them, and rate only those.</p>
          ) : (
            <OptionalText
              label={q.rows === "faculty" ? "Let students choose who to rate" : "Let students skip a row"}
              value={q.skipLabel}
              fallback={q.rows === "faculty" ? "Has not taught me" : "Not applicable"}
              onChange={(skipLabel) => patch({ skipLabel })}
            />
          )}
        </>
      );
    case "names":
      return (
        <div className="fe-field">
        <div className="fe-pair">
          <span className="small">How many names</span>
          <NumberBox label="How many names" value={q.count} max={10} onChange={(count) => patch({ count })} />
          <select aria-label="Where the names come from" value={q.source ?? "typed"} onChange={(e) => patch({ source: e.target.value === "faculty" ? "faculty" : undefined })}>
            <option value="faculty">Choose from the faculty list</option>
            <option value="typed">Type the names</option>
          </select>
        </div>
        {q.source === "faculty" && <ListPanel from="faculty" />}
        </div>
      );
    case "pledge":
      return (
        <label className="fe-field">
          <span>Text students agree to</span>
          <textarea rows={3} maxLength={2000} value={q.text} onChange={(e) => patch({ text: e.target.value })} />
        </label>
      );
    default:
      return null;
  }
}

function NumberBox({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <input type="number" min={1} max={max} value={value} aria-label={label} onChange={(e) => onChange(Math.max(1, Math.min(max, Math.round(Number(e.target.value) || 1))))} />
  );
}

/** Where a question's choices or rows come from: typed here, or one of the lists in Settings. */
function Source({
  title,
  noun,
  from,
  items,
  lists,
  setFrom,
  setItems,
}: {
  title: string;
  noun: string;
  from?: RowSource;
  items: string[];
  lists: Lists;
  setFrom: (f: RowSource | undefined) => void;
  setItems: (next: string[]) => void;
}) {
  return (
    <div className="fe-field">
      <span>{title}</span>
      <div className="fe-pair">
        <select aria-label={`${title}: where they come from`} value={from ?? ""} onChange={(e) => setFrom((e.target.value || undefined) as RowSource | undefined)}>
          <option value="">Typed in here</option>
          {(Object.keys(LIST_NAMES) as RowSource[]).map((k) => (
            <option key={k} value={k}>
              From the {LIST_NAMES[k]} list
            </option>
          ))}
        </select>
      </div>
      {from ? (
        <ListPanel from={from} />
      ) : (
        <ItemsEditor items={items} setItems={setItems} noun={noun} />
      )}
    </div>
  );
}

/** A rating question's choices: wording, order, score, add and remove. */
function ScoredChoices({ q, update }: { q: Extract<EditQ, { type: "single" }>; update: (fn: (q: EditQ) => EditQ) => void }) {
  const choices: Choice[] = q.choices ?? q.options.map((o, i) => ({ value: o, label: optionLabel(q, o), score: q.scores?.[i] ?? null }));
  const set = (next: Choice[]) => update((x) => ({ ...x, choices: next }) as EditQ);
  const at = (i: number, p: Partial<Choice>) => set(choices.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const move = (i: number, d: number) => {
    const next = [...choices];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set(next);
  };
  return (
    <div className="fe-field">
      <span>Answer choices and their scores</span>
      <ol className="fe-choices">
        {choices.map((c, i) => (
          <li key={i}>
            <input type="text" maxLength={120} value={c.label} aria-label={`Choice ${i + 1}`} onChange={(e) => at(i, { label: e.target.value })} />
            <label className="fe-score">
              Score
              <input
                type="number"
                min={0}
                max={MAX_SCORE}
                value={c.score ?? ""}
                disabled={c.score === null}
                aria-label={`Score of choice ${i + 1}`}
                onChange={(e) => at(i, { score: Math.max(0, Math.min(MAX_SCORE, Math.round(Number(e.target.value) || 0))) })}
              />
            </label>
            <label className="fe-check small">
              <input type="checkbox" checked={c.score === null} onChange={(e) => at(i, { score: e.target.checked ? null : 1 })} />
              Not counted
            </label>
            <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up" title="Move up">
              ↑
            </button>
            <button type="button" className="icon-btn" disabled={i === choices.length - 1} onClick={() => move(i, 1)} aria-label="Move down" title="Move down">
              ↓
            </button>
            <button
              type="button"
              className="icon-btn danger"
              disabled={choices.length <= 2}
              onClick={() => set(choices.filter((_, j) => j !== i))}
              aria-label={`Remove ${c.label}`}
              title="Remove"
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <div className="fe-pair">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={choices.length >= 15}
          onClick={() => set([...choices, { label: "", score: Math.max(0, ...choices.map((c) => c.score ?? 0)) + 1 }])}
        >
          + Add choice
        </button>
      </div>
      <p className="muted small">
        The score counts in the averages (higher = better). Renaming or removing a choice keeps the answers already given, with their
        score.
      </p>
    </div>
  );
}

/** The names in a list, with a button to change them right here. */
function ListPanel({ from }: { from: RowSource }) {
  const { lists, saveList } = useContext(ListsContext);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const name = LIST_NAMES[from];

  async function save() {
    const items = (draft ?? []).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
    if (new Set(items.map((x) => x.toLowerCase())).size !== items.length) return setMsg({ ok: false, text: "A name appears twice." });
    setBusy(true);
    const err = await saveList(from, items);
    setBusy(false);
    setMsg(err ? { ok: false, text: err } : { ok: true, text: `${name} list saved.` });
    if (!err) setDraft(null);
  }

  return (
    <div className="fe-list">
      {draft ? (
        <ItemsEditor items={draft} setItems={(n) => (setDraft(n), setMsg(null))} noun={from === "faculty" ? "Faculty member" : "Entry"} />
      ) : (
        <ol className="fe-list-items" aria-label={`${name} list`}>
          {lists[from].map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      )}
      <div className="fe-pair">
        {draft ? (
          <>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy}>
              Save {name} list
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setDraft(null), setMsg(null))} disabled={busy}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setDraft([...lists[from]]), setMsg(null))}>
            Edit {name} list
          </button>
        )}
        {msg && <span className={msg.ok ? "ok-text" : "err-text"}>{msg.text}</span>}
      </div>
      <p className="muted small">
        Students choose from these {lists[from].length}. The list is shared by every question that uses it; a batch with its own list (on its
        batch page) keeps that one.
      </p>
    </div>
  );
}
