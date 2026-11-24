'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/fetch-json';
import { Logo } from '../Logo';
import { useDraft } from './DraftContext';

const TABS = [['responses', 'Responses'], ['questions', 'Questions'], ['faculty', 'Faculty'], ['batches', 'Batches'], ['settings', 'Form settings'], ['team', 'Team']] as const;

export function Shell({ email, children }: { email: string; children: React.ReactNode }) {
  const d = useDraft(), path = usePathname(), router = useRouter();
  async function signOut() {
    if (d.dirty && !confirm('Sign out and lose unsaved changes?')) return;
    d.discard();
    await api('/api/auth/logout', 'POST', {}).catch(() => {});
    router.replace('/admin/login'); router.refresh();
  }
  return (
    <div className="admin">
      <header className="top"><div>
        <Logo />
        <span className={d.dirty ? 'status dirty' : 'status'} role="status">{d.dirty ? 'Unsaved changes' : 'All changes saved'}</span>
        {d.dirty && <button type="button" className="btn line" onClick={() => { if (confirm('Discard all unsaved changes?')) d.discard(); }}>Discard</button>}
        <button type="button" className="btn" disabled={!d.dirty || d.saving} onClick={() => void d.save()}>{d.saving ? 'Saving…' : 'Save changes'}</button>
        <a className="btn line" href="/" target="_blank" rel="noopener">Open form</a>
        <button type="button" className="btn line" onClick={() => void signOut()}>Sign out</button>
      </div></header>
      <div className="page">
        <nav className="tabs" aria-label="Admin">
          {TABS.map(([k, v]) => <Link key={k} href={`/admin/${k}`} aria-current={path === `/admin/${k}` ? 'page' : undefined}>{v}</Link>)}
        </nav>
        <main>
          {d.signedOut ? <SignInAgain email={email} /> : d.error && <div className="msg" role="alert">{d.error}</div>}
          {children}
        </main>
      </div>
    </div>
  );
}

/** Shown when the session ends during editing, so unsaved changes survive signing in again. */
function SignInAgain({ email }: { email: string }) {
  const { resume } = useDraft();
  const [password, setPassword] = useState(''), [error, setError] = useState('');
  return (
    <form className="card items" onSubmit={async (e) => {
      e.preventDefault();
      try { await api('/api/auth/login', 'POST', { email, password }); resume(); } catch (x) { setError((x as Error).message); }
    }}>
      <h2>Sign in again</h2>
      <p className="soft">Your session ended. Your unsaved changes are kept; sign in and save again.</p>
      <label className="f"><span>Password for {email}</span><input className="inp" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <div className="msg" role="alert" style={{ margin: 0 }}>{error}</div>}
      <div><button className="btn" type="submit">Sign in</button></div>
    </form>
  );
}
