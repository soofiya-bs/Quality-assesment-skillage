'use client';

import { useEffect, useState } from 'react';
import { apiRetry } from '@/lib/fetch-json';
import { cleanBatch } from '@/lib/form/logic';
import type { PublicForm } from '@/lib/form/types';
import { Logo } from '../Logo';
import { StudentForm } from './StudentForm';

/** Loads the live form. ?batch=BA-01 in the address fills in and locks the batch. */
export function StudentApp() {
  const [form, setForm] = useState<PublicForm | null>(null);
  const [preset, setPreset] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    setPreset(cleanBatch(new URLSearchParams(location.search).get('batch') ?? ''));
    apiRetry<PublicForm>('/api/form', 'GET', undefined, () => {}).then(
      (f) => { if (live) { setForm(f); document.title = `${f.settings.title} – Skillage Academy`; } },
      (e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [attempt]);

  if (form) return <StudentForm initialForm={form} presetBatch={preset} />;
  return (
    <div className="student">
      <header className="top"><div className="bar"><Logo /><span className="who">Student Feedback</span></div></header>
      <div className="wrap"><div className="cover">
        {error ? (
          <>
            <div className="notice" role="alert" style={{ margin: '0 0 18px' }}>The form could not be loaded. {error}</div>
            <button type="button" className="btn" onClick={() => setAttempt(attempt + 1)}>Try again</button>
          </>
        ) : <p className="lead" role="status">Loading the form…</p>}
      </div></div>
    </div>
  );
}
