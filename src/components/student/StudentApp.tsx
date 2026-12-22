"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import type { Answers, FormSettings, LevelId, ResolvedLevel } from "@/lib/form/types";
import { isVisible, nameKey, validateAnswers } from "@/lib/form/validate";
import { QuestionField } from "./QuestionField";

type Batch = { id: number; name: string; levels: LevelId[] };
type LevelChoice = { id: LevelId; short: string; done: boolean };
type Who = { batch: { id: number; name: string }; name: string; levels: LevelChoice[] };
type Loaded = { batch: { id: number; name: string }; name: string; level: ResolvedLevel; settings: FormSettings };

const DRAFT_HOURS = 24;

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function StudentApp({ batches }: { batches: Batch[] }) {
  const [who, setWho] = useState<Who | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function openLevel(w: Who, level: LevelId) {
    setBusy(true);
    setError("");
    try {
      const { ok, data } = await post("/api/form", { batchId: w.batch.id, name: w.name, level });
      if (ok) setLoaded(data as Loaded);
      else if (data.already) {
        // Submitted from another device meanwhile: mark it and stay on the list.
        setWho({ ...w, levels: w.levels.map((l) => (l.id === level ? { ...l, done: true } : l)) });
        setError(data.error);
      } else setError(data.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("No connection. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  function onIdentified(w: Who) {
    setWho(w);
    const todo = w.levels.filter((l) => !l.done);
    // Only one level open for this batch: go straight to it.
    if (w.levels.length === 1 && todo.length === 1) openLevel(w, todo[0].id);
  }

  function onSubmitted() {
    if (!who || !loaded) return setDone("Your feedback has been submitted.");
    const next = { ...who, levels: who.levels.map((l) => (l.id === loaded.level.id ? { ...l, done: true } : l)) };
    setWho(next);
    setLoaded(null);
    setDone(`Your ${loaded.level.short} feedback has been submitted.`);
  }

  const remaining = who?.levels.filter((l) => !l.done) ?? [];
  let body: React.ReactNode;
  if (done) {
    body = (
      <ThankYou
        message={done}
        more={remaining.length ? `${remaining.length} more level${remaining.length === 1 ? " is" : "s are"} open for your batch.` : undefined}
        onMore={remaining.length ? () => setDone(null) : undefined}
      />
    );
  } else if (loaded) {
    body = <FeedbackForm data={loaded} onDone={onSubmitted} />;
  } else if (who && who.levels.length > 1) {
    body = <LevelPicker who={who} busy={busy} error={error} onPick={(l) => openLevel(who, l)} onBack={() => setWho(null)} />;
  } else {
    body = <Start batches={batches} onIdentified={onIdentified} onAlready={setDone} outerError={error} outerBusy={busy} />;
  }

  return (
    <main className="student">
      <header className="student-top">
        <Logo size="sm" />
      </header>
      {body}
    </main>
  );
}

function LevelPicker({
  who,
  busy,
  error,
  onPick,
  onBack,
}: {
  who: Who;
  busy: boolean;
  error: string;
  onPick: (l: LevelId) => void;
  onBack: () => void;
}) {
  const left = who.levels.filter((l) => !l.done).length;
  return (
    <section className="card level-pick">
      <p className="eyebrow">{who.batch.name}</p>
      <h1>Hi {who.name.split(" ")[0]}, choose a level</h1>
      <p className="muted">
        {left === who.levels.length
          ? `${who.levels.length} levels are open for your batch. Fill in each one. You can do them one after another.`
          : `${left} of ${who.levels.length} levels left.`}
      </p>
      <div className="level-list">
        {who.levels.map((l, i) => (
          <button key={l.id} type="button" className={`level-item ${l.done ? "is-done" : ""}`} disabled={l.done || busy} onClick={() => onPick(l.id)}>
            <span className="level-num">{l.done ? "✓" : i + 1}</span>
            <span className="level-name">{l.short}</span>
            <span className="level-state">{l.done ? "Submitted" : "Start →"}</span>
          </button>
        ))}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
        Not you? Change name or batch
      </button>
    </section>
  );
}

function Start({
  batches,
  onIdentified,
  onAlready,
  outerError,
  outerBusy,
}: {
  batches: Batch[];
  onIdentified: (w: Who) => void;
  onAlready: (msg: string) => void;
  outerError: string;
  outerBusy: boolean;
}) {
  const [batchId, setBatchId] = useState<string>(batches.length === 1 ? String(batches[0].id) : "");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!batchId) return setError("Please select your batch.");
    if (!name.trim()) return setError("Your name is required. Please enter your full name.");
    if ((name.match(/\p{L}/gu) ?? []).length < 3) return setError("Please enter your full name (at least 3 letters).");
    setBusy(true);
    try {
      const { ok, data } = await post("/api/form", { batchId: Number(batchId), name });
      if (ok) onIdentified(data as Who);
      else if (data.already) onAlready(data.error);
      else setError(data.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("No connection. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }
  const shownError = error || outerError;

  return (
    <section className="hero">
      <div className="hero-text">
        <p className="eyebrow">Your voice shapes Skillage</p>
        <h1>Feedback Quality Record</h1>
        <p className="lead">Tell us honestly how your journey is going. It takes about 10–15 minutes.</p>
        <ul className="promise">
          <li>
            <strong>Read by the Skillage team.</strong> Your name is saved with your answers, so the team can follow up on the issues you raise.
          </li>
          <li>
            <strong>Saved as you go.</strong> If the page closes, your answers are still here when you come back on this device.
          </li>
        </ul>
      </div>
      <form className="card start-card" onSubmit={go} noValidate>
        <h2>Let’s begin</h2>
        {batches.length === 0 ? (
          <p className="muted">No batch is taking feedback right now. Please check with your coordinator.</p>
        ) : (
          <>
            <label className="field">
              <span>
                Batch <span className="req" aria-hidden>*</span>
              </span>
              <select value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
                <option value="">Select your batch</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>
                Your full name <span className="req" aria-hidden>*</span>
              </span>
              <input
                type="text"
                autoComplete="name"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name (required)"
                required
                aria-required="true"
                aria-invalid={!!shownError && !name.trim()}
              />
              <small className="muted">Required, so the team can follow up with you.</small>
            </label>
            {shownError && (
              <p className="form-error" role="alert">
                {shownError}
              </p>
            )}
            <button className="btn btn-primary btn-block" disabled={busy || outerBusy}>
              {busy || outerBusy ? "Opening…" : "Start feedback"}
            </button>
          </>
        )}
      </form>
    </section>
  );
}

function FeedbackForm({ data, onDone }: { data: Loaded; onDone: () => void }) {
  const { batch, level, settings, name } = data;
  const draftKey = `sk-draft:${batch.id}:${level.id}:${nameKey(name)}`;
  const [answers, setAnswers] = useState<Answers>({});
  const [page, setPage] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const restored = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Restore a draft for this student, batch and level.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw) as { at: number; answers: Answers; page: number };
        if (Date.now() - d.at < DRAFT_HOURS * 3_600_000) {
          setAnswers(d.answers);
          setPage(Math.min(d.page, level.sections.length - 1));
        } else localStorage.removeItem(draftKey);
      }
    } catch {}
    restored.current = true;
  }, [draftKey, level.sections.length]);

  useEffect(() => {
    if (!restored.current) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), answers, page }));
    } catch {}
  }, [answers, page, draftKey]);

  const section = level.sections[page];
  const visible = useMemo(() => section.questions.filter((q) => isVisible(q, answers)), [section, answers]);
  const last = page === level.sections.length - 1;

  function set(key: string, value: unknown) {
    setAnswers((a) => ({ ...a, [key]: value }));
    setErrors((e) => {
      const base = key.split("__")[0];
      if (!e[base]) return e;
      const { [base]: _, ...rest } = e;
      return rest;
    });
  }

  function scrollTo(id?: string) {
    const el = id ? document.getElementById(`q-${id}`) : topRef.current;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function sectionErrors(): Record<string, string> {
    const all = validateAnswers(level, answers, settings).errors;
    const ids = new Set(visible.map((q) => q.id));
    return Object.fromEntries(Object.entries(all).filter(([k]) => ids.has(k)));
  }

  function next() {
    const errs = sectionErrors();
    setErrors(errs);
    const first = visible.find((q) => errs[q.id]);
    if (first) return scrollTo(first.id);
    setPage((p) => p + 1);
    requestAnimationFrame(() => scrollTo());
  }

  function back() {
    setErrors({});
    setPage((p) => Math.max(0, p - 1));
    requestAnimationFrame(() => scrollTo());
  }

  async function submit() {
    const errs = sectionErrors();
    setErrors(errs);
    const first = visible.find((q) => errs[q.id]);
    if (first) return scrollTo(first.id);

    const { answers: clean, errors: allErrs } = validateAnswers(level, answers, settings);
    const firstBad = level.sections.findIndex((s) => s.questions.some((q) => allErrs[q.id]));
    if (firstBad >= 0) {
      setPage(firstBad);
      setErrors(allErrs);
      return;
    }
    setBusy(true);
    setSubmitError("");
    try {
      const { ok, status, data: res } = await post("/api/responses", {
        batchId: batch.id,
        level: level.id,
        name,
        answers: clean,
        named: true, // this page tells the student that the name is saved with the answers
      });
      if (ok) {
        try {
          localStorage.removeItem(draftKey);
        } catch {}
        onDone();
        return;
      }
      if (res.errors) {
        const bad = level.sections.findIndex((s) => s.questions.some((q) => res.errors[q.id]));
        if (bad >= 0) setPage(bad);
        setErrors(res.errors);
      }
      setSubmitError(
        status >= 500 ? "The server is busy. Your answers are saved here: please press Submit again in a moment." : res.error,
      );
    } catch {
      setSubmitError("No connection. Your answers are saved on this device: press Submit again when you’re back online.");
    } finally {
      setBusy(false);
    }
  }

  const progress = Math.round(((page + 1) / level.sections.length) * 100);
  const today = new Date().toLocaleDateString("en-GB");

  return (
    <div className="form-wrap" ref={topRef}>
      <div className="form-head card">
        <div>
          <p className="eyebrow">{level.short}</p>
          <h1 className="form-title">{level.title}</h1>
          <p className="muted">
            {batch.name} · {today}
          </p>
          <p className="named-note">
            Filling in as <strong>{name}</strong>. The Skillage admin team will see your name with your answers.
          </p>
        </div>
        <div className="progress" aria-label={`Section ${page + 1} of ${level.sections.length}`}>
          <div className="progress-bar">
            <span style={{ width: `${progress}%` }} />
          </div>
          <span className="progress-text">
            Section {page + 1} of {level.sections.length}
          </span>
        </div>
      </div>

      <section className="card section">
        <h2 className="section-title">{section.title}</h2>
        {visible.map((q) => (
          <QuestionField key={q.id} q={q} answers={answers} set={set} error={errors[q.id]} settings={settings} />
        ))}
        {submitError && (
          <p className="form-error" role="alert">
            {submitError}
          </p>
        )}
        <div className="nav">
          {page > 0 ? (
            <button type="button" className="btn btn-ghost" onClick={back} disabled={busy}>
              Back
            </button>
          ) : (
            <span />
          )}
          {last ? (
            <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
              {busy ? "Submitting…" : "Submit feedback"}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={next}>
              Next
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function ThankYou({ message, more, onMore }: { message: string; more?: string; onMore?: () => void }) {
  return (
    <section className="card thanks">
      <div className="thanks-icon" aria-hidden>
        ✓
      </div>
      <h1>Thank you!</h1>
      <p>{message}</p>
      {more && onMore ? (
        <>
          <p className="muted">{more}</p>
          <button type="button" className="btn btn-primary" onClick={onMore}>
            Fill in the next level
          </button>
        </>
      ) : (
        <p className="muted">You can close this page now.</p>
      )}
    </section>
  );
}
