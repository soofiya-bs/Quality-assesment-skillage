'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, apiRetry } from '@/lib/fetch-json';
import { NA, batchKey, levelQuestions, matches, questionColumns, partColumns, validateQuestion } from '@/lib/form/logic';
import type { Answer, Answers, Level, PublicForm, Question, Section } from '@/lib/form/types';
import { Logo } from '../Logo';
import { AnswerField, domId, type Raw } from './AnswerField';
import { Doodle } from './Doodle';

const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const newId = () => `r${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Drafts live in the browser until submitted. Storage may be blocked, so failures are ignored. */
interface Draft { id: string; date: string; step: number; raw: Raw }
const draftKey = (level: string, batch: string) => `skillage:${level}:${batchKey(batch)}`;
/** Remembers, on this device only, that a response was sent. */
const sentKey = (level: string, batch: string) => `skillage-sent:${level}:${batchKey(batch)}`;
function storage<T>(fn: (s: Storage) => T): T | null { try { return fn(localStorage); } catch { return null; } }

/** Turns what is on screen into the stored answers: "Other" text folded in, "not applicable" filled in. */
function toAnswers(level: Level, raw: Raw): Answers {
  const out: Answers = {};
  for (const q of levelQuestions(level)) for (const p of q.parts) for (const c of partColumns(q, p)) {
    if (q.naOk && raw[`${q.id}~na`]) { out[c.key] = NA; continue; }
    const v = raw[c.key] as Answer | undefined;
    const fold = (x: string) => (p.other && x === p.other ? `${p.other}: ${String(raw[`${c.key}~other`] ?? '').trim()}` : x);
    out[c.key] = Array.isArray(v) ? v.map(fold) : v == null ? '' : fold(v);
  }
  return out;
}

/** Drops saved choices the form no longer offers, and fills in today's date. */
function fixDraft(level: Level, saved: Raw): Raw {
  const raw = { ...saved };
  for (const q of levelQuestions(level)) for (const p of q.parts) {
    const key = `${q.id}.${p.k}`, options = [...(p.options ?? []), p.other ?? ''], v = raw[key];
    if (p.type === 'multi' && Array.isArray(v)) raw[key] = v.filter((o) => options.includes(o));
    if (p.type === 'single' && v && !options.includes(v as string)) delete raw[key];
    if (p.type === 'date' && !v) raw[key] = today();
  }
  return raw;
}

const sectionErrors = (s: Section, a: Answers): Record<string, string> => Object.assign({}, ...s.questions.map((q) => validateQuestion(q, a)));
const hasErrors = (e: Record<string, string>) => Object.keys(e).length > 0;

type View = { page: 'cover' } | { page: 'form'; level: Level; id: string; step: number } | { page: 'done'; level: string; batch: string };

export function StudentForm({ initialForm, presetBatch }: { initialForm: PublicForm; presetBatch: string }) {
  const [form, setForm] = useState(initialForm);
  const [view, setView] = useState<View>({ page: 'cover' });
  const [batch, setBatch] = useState(presetBatch);
  const [date, setDate] = useState('');
  const [raw, setRaw] = useState<Raw>({});
  const [checked, setChecked] = useState<Set<number>>(new Set()); // sections whose missing answers are shown
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(''); // what the submit button says while working
  const [jump, setJump] = useState(0); // changes when the page should scroll to the first missing answer
  const onCover = view.page !== 'form';

  useEffect(() => { setDate(today()); }, []);

  // Pick up admin changes when a student comes back to the opening page.
  const refresh = useCallback(async () => {
    try { setForm(await api<PublicForm>('/api/form')); } catch { /* offline: keep the form already loaded */ }
  }, []);
  useEffect(() => {
    if (!onCover) return;
    const f = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [onCover, refresh]);

  useEffect(() => {
    if (view.page !== 'form') return;
    const draft: Draft = { id: view.id, date, step: view.step, raw };
    storage((s) => s.setItem(draftKey(view.level.id, batch), JSON.stringify(draft)));
  }, [view, date, raw, batch]);

  const page = view.page, step = view.page === 'form' ? view.step : 0;
  useEffect(() => { scrollTo(0, 0); }, [page, step]);
  useEffect(() => {
    const bad = jump && document.querySelector('.q.bad');
    if (bad) scrollTo(0, bad.getBoundingClientRect().top + scrollY - 130);
  }, [jump]);

  const answers = useMemo(() => (view.page === 'form' ? toAnswers(view.level, raw) : {}), [view, raw]);
  const knownBatch = form.batches.find((b) => batchKey(b) === batchKey(batch));

  function start(level: Level) {
    const name = form.restricted ? knownBatch ?? '' : batch.replace(/\s+/g, ' ').trim();
    if (!batchKey(name)) {
      setNotice(presetBatch && form.restricted ? `Batch “${presetBatch}” is not open for feedback.` : form.restricted ? 'Choose your batch first.' : 'Enter your batch name first.');
      document.getElementById('batch')?.focus();
      return;
    }
    if (!date || date > today()) { setNotice('Choose today’s date or an earlier one.'); document.getElementById('date')?.focus(); return; }
    const d = storage((s) => JSON.parse(s.getItem(draftKey(level.id, name)) ?? 'null') as Draft | null);
    if (!d && storage((s) => s.getItem(sentKey(level.id, name)))
      && !confirm(`${level.name} feedback for batch ${name} was already sent from this device. Continue only if another student is using it now.`)) return;
    setBatch(name);
    setRaw(fixDraft(level, d?.raw ?? {}));
    setChecked(new Set()); setNotice('');
    setView({ page: 'form', level, id: d?.id ?? newId(), step: Math.min(d?.step ?? 0, level.sections.length - 1) });
  }

  function showErrors(v: Extract<View, { page: 'form' }>, at: number, message = 'Some questions above still need an answer. They are outlined in red.') {
    setView({ ...v, step: at });
    setChecked((c) => new Set(c).add(at));
    setNotice(message);
    setJump((j) => j + 1);
  }

  async function next(v: Extract<View, { page: 'form' }>) {
    const { level } = v;
    if (hasErrors(sectionErrors(level.sections[v.step], answers))) return showErrors(v, v.step);
    setNotice('');
    if (v.step < level.sections.length - 1) return setView({ ...v, step: v.step + 1 });
    const bad = level.sections.findIndex((s) => hasErrors(sectionErrors(s, answers)));
    if (bad >= 0) return showErrors(v, bad);
    setBusy('Submitting…');
    try {
      const r = await apiRetry<{ ok: boolean; batch?: string; error?: string; stale?: boolean }>('/api/responses', 'POST',
        { version: form.version, id: v.id, batch, level: level.id, date, answers }, () => setBusy('Trying again…'));
      if (!r.ok && r.stale) return await formChanged(v, r.error ?? '');
      if (!r.ok) throw new Error(r.error);
      storage((s) => { s.removeItem(draftKey(level.id, batch)); s.setItem(sentKey(level.id, batch), today()); });
      setRaw({});
      setView({ page: 'done', level: level.name, batch: r.batch ?? batch });
    } catch (e) {
      setNotice(`Not submitted: ${(e as Error).message} Your answers are still here. Please try again.`);
    } finally { setBusy(''); }
  }

  /** The admin changed the form while this student was filling it in: load the new version and keep the answers. */
  async function formChanged(v: Extract<View, { page: 'form' }>, reason: string) {
    const fresh = await api<PublicForm>('/api/form');
    setForm(fresh);
    const level = fresh.settings.open && fresh.levels.find((l) => l.id === v.level.id);
    if (!level) { setView({ page: 'cover' }); setNotice(reason); return; }
    const kept = fixDraft(level, raw), a = toAnswers(level, kept);
    setRaw(kept); setChecked(new Set());
    const bad = level.sections.findIndex((s) => hasErrors(sectionErrors(s, a)));
    if (bad >= 0) showErrors({ ...v, level }, bad, 'This form was updated while you were filling it in. Your answers are kept. Please complete the questions outlined in red.');
    else {
      setView({ ...v, level, step: level.sections.length - 1 });
      setNotice(`This form was updated while you were filling it in (${reason}) Please check your answers and submit again.`);
    }
  }

  if (view.page === 'done') return (
    <div className="student">
      <Bar><span className="who">Student Feedback</span></Bar>
      <div className="wrap"><div className="done">
        <Doodle name="bubble" />
        <h1>Feedback submitted</h1>
        <p>Thank you. Your {view.level} feedback for batch {view.batch} has been recorded.</p>
        <button type="button" className="btn" onClick={() => { setView({ page: 'cover' }); void refresh(); }}>Submit another response</button>
      </div></div>
    </div>
  );

  if (view.page === 'form') {
    const { level } = view, section = level.sections[view.step], last = view.step === level.sections.length - 1;
    const missing = level.sections.map((s) => s.questions.filter((q) => hasErrors(validateQuestion(q, answers))).length);
    const total = levelQuestions(level).length, done = total - missing.reduce((x, y) => x + y, 0);
    const errors = checked.has(view.step) ? sectionErrors(section, answers) : {};
    const change = (c: Raw) => setRaw((r) => ({ ...r, ...c }));
    const needsText = section.questions.some((q) => !q.optional && q.parts.some((p) => p.type === 'text'));
    return (
      <div className="student">
        <Bar>
          <span className="who">{level.name} · {batch}</span>
          <div className="prog"><span>{done} of {total} answered</span><div className="track"><div style={{ width: `${(100 * done) / total}%` }} /></div></div>
        </Bar>
        <div className="wrap"><div className="layout">
          <Steps level={level} step={view.step} missing={missing} go={(i) => { setNotice(''); setView({ ...view, step: i }); }} />
          <div>
            <div className="sec">
              <p className="eyebrow">Section {view.step + 1} of {level.sections.length}</p>
              <h2>{section.title}</h2>
              <p>{section.questions.some((q) => q.optional) ? 'Please answer every question not marked optional.' : 'Please answer every question.'}{needsText && ' If you have nothing to add to a written question, tap “Nothing to add”.'}</p>
            </div>
            <form noValidate onSubmit={(e) => { e.preventDefault(); void next(view); }}>
              {section.questions.map((q) => <QuestionCard key={q.id} q={q} raw={raw} answers={answers} errors={errors} set={change} />)}
              {notice && <div className="notice" role="alert">{notice}</div>}
              <div className="nav">
                <button type="button" className="btn ghost" onClick={() => { setNotice(''); setView(view.step ? { ...view, step: view.step - 1 } : { page: 'cover' }); }}>{view.step ? 'Back' : 'Change level'}</button>
                <button type="submit" className="btn" disabled={!!busy}>{busy || (last ? 'Submit feedback' : 'Next section')}</button>
              </div>
            </form>
          </div>
        </div></div>
        <datalist id="faculty">{form.faculty.map((f) => <option key={f} value={f} />)}</datalist>
      </div>
    );
  }

  const { settings } = form;
  const closedPreset = presetBatch && form.restricted && !knownBatch ? `Batch “${presetBatch}” is not open for feedback.` : '';
  return (
    <div className="student">
      <Bar><span className="who">Student Feedback</span></Bar>
      <div className="wrap"><div className="cover">
        <div className="hero">
          <div>
            <p className="eyebrow">Skillage Academy</p>
            <h1>{settings.title}</h1>
            <p className="lead">{settings.open ? settings.intro : settings.closedMessage || 'This form is closed.'}</p>
          </div>
          {settings.open && (
            <div className="card">
              <Doodle name="spark" />
              <div className="field">
                <label htmlFor="batch">Batch</label>
                {form.restricted && !presetBatch ? (
                  <select id="batch" className="inp" value={knownBatch ?? ''} onChange={(e) => setBatch(e.target.value)}>
                    <option value="">{form.batches.length ? 'Choose your batch' : 'No batch is open'}</option>
                    {form.batches.map((b) => <option key={b}>{b}</option>)}
                  </select>
                ) : (
                  <input id="batch" className="inp" value={knownBatch && presetBatch ? knownBatch : batch} maxLength={31} readOnly={!!presetBatch} autoComplete="off" list="batches" placeholder="e.g. BA-01" onChange={(e) => setBatch(e.target.value)} />
                )}
              </div>
              <div className="field">
                <label htmlFor="date">Date</label>
                <input id="date" className="inp" type="date" value={date} max={date ? today() : undefined} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
          )}
        </div>
        {(notice || closedPreset) && <div className="notice" role="alert">{notice || closedPreset}</div>}
        {settings.open && (
          <div className="climb" data-n={Math.min(4, form.levels.length)} style={{ '--n': Math.min(4, form.levels.length) } as React.CSSProperties}>
            {form.levels.length === 4 && <Doodle name="climb" />}
            {form.levels.map((l, i) => (
              <button key={l.id} type="button" className="level" style={{ '--i': form.levels.length > 4 ? 0 : i } as React.CSSProperties} onClick={() => start(l)}>
                <b>{l.name}</b><span>{l.blurb}</span><em>Start {l.sections.length} {l.sections.length === 1 ? 'section' : 'sections'}</em>
              </button>
            ))}
          </div>
        )}
      </div></div>
      <datalist id="batches">{!form.restricted && form.batches.map((b) => <option key={b} value={b} />)}</datalist>
    </div>
  );
}

function Bar({ children }: { children: React.ReactNode }) {
  return <header className="top"><div className="bar"><Logo />{children}</div></header>;
}

function Steps({ level, step, missing, go }: { level: Level; step: number; missing: number[]; go: (i: number) => void }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (tab && nav.current) nav.current.scrollLeft = tab.offsetLeft - nav.current.offsetLeft - 40;
  }, [step]);
  return (
    <nav ref={nav} className="steps" aria-label="Sections">
      {level.sections.map((s, i) => (
        <button key={i} type="button" className={missing[i] ? '' : 'done'} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
          <i>{missing[i] ? i + 1 : '✓'}</i><span>{s.title}</span>
        </button>
      ))}
    </nav>
  );
}

function QuestionCard({ q, raw, answers, errors, set }: { q: Question; raw: Raw; answers: Answers; errors: Record<string, string>; set: (c: Raw) => void }) {
  const auto = !!q.naWhen && matches(q.naWhen, answers), na = !!q.naOk && !!raw[`${q.id}~na`];
  const bad = questionColumns(q).some((c) => errors[c.key]);
  return (
    <section className={`q${auto || na ? ' off' : ''}${bad ? ' bad' : ''}`} aria-labelledby={`${domId(q.id)}-t`}>
      <p className="qt" id={`${domId(q.id)}-t`}>{q.n && <small>{q.n}.</small>}<span>{q.text}{q.optional && <em className="opt-tag">Optional</em>}</span></p>
      {q.hint && <p className="hint">{q.hint}</p>}
      {auto && <p className="hint">Not applicable, based on your earlier answer.</p>}
      {q.naOk && <button type="button" className="mini" aria-pressed={na} onClick={() => set({ [`${q.id}~na`]: !na })}>Not applicable to me</button>}
      <div className="parts">{q.parts.map((p) => <div key={p.k} className="part"><AnswerField q={q} p={p} raw={raw} errors={errors} set={set} /></div>)}</div>
    </section>
  );
}
