'use client';

import { produce } from 'immer';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError, api } from '@/lib/fetch-json';
import type { FormConfig } from '@/lib/form/types';

interface DraftState {
  draft: FormConfig;
  dirty: boolean;
  saving: boolean;
  error: string;
  signedOut: boolean;
  update: (change: (d: FormConfig) => void) => void;
  save: () => Promise<void>;
  discard: () => void;
  resume: () => void;
}
const Ctx = createContext<DraftState | null>(null);
export const useDraft = () => useContext(Ctx)!;

/** Holds the edited form across the admin pages until it is saved. */
export function DraftProvider({ initial, children }: { initial: FormConfig; children: React.ReactNode }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const dirty = useMemo(() => draft !== saved && JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = useCallback((change: (d: FormConfig) => void) => setDraft((d) => produce(d, (x) => { change(x); })), []);

  const save = useCallback(async () => {
    setSaving(true); setError('');
    try {
      const next = await api<FormConfig>('/api/admin/form', 'PUT', { config: draft, baseVersion: draft.version });
      setSaved(next); setDraft(next);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setSignedOut(true);
      setError((e as Error).message);
      scrollTo(0, 0);
    } finally { setSaving(false); }
  }, [draft]);

  const value = { draft, dirty, saving, error, signedOut, update, save,
    discard: () => { setDraft(saved); setError(''); }, resume: () => { setSignedOut(false); setError(''); } };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
