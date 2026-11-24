'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/fetch-json';
import { Logo } from '../Logo';

export function SignIn({ mode, keyRequired }: { mode: 'login' | 'setup'; keyRequired?: boolean }) {
  const router = useRouter(), setup = mode === 'setup';
  const [v, setV] = useState({ name: '', email: '', password: '', again: '', setupKey: '' });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const field = (k: keyof typeof v, label: string, type: string, autoComplete: string) => (
    <label className="f"><span>{label}</span>
      <input className="inp" type={type} name={k} autoComplete={autoComplete} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} required />
    </label>
  );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (setup && v.password !== v.again) return setError('The two passwords do not match.');
    setBusy(true); setError('');
    try {
      await api(setup ? '/api/auth/setup' : '/api/auth/login', 'POST', setup ? { name: v.name, email: v.email, password: v.password, setupKey: v.setupKey } : { email: v.email, password: v.password });
      router.replace('/admin/responses'); router.refresh();
    } catch (x) { setError((x as Error).message); setBusy(false); }
  }
  return (
    <div className="admin">
      <header className="top"><div><Logo /></div></header>
      <div className="login">
        <form className="card" onSubmit={(e) => void submit(e)}>
          <h1>{setup ? 'Create the first admin' : 'Feedback admin'}</h1>
          <p className="soft">{setup ? 'This account can change the form, see responses and add other admins.' : 'Sign in to manage the feedback form.'}</p>
          {setup && field('name', 'Name', 'text', 'name')}
          {field('email', 'Email', 'email', 'username')}
          {field('password', setup ? 'Password (8 characters or more)' : 'Password', 'password', setup ? 'new-password' : 'current-password')}
          {setup && field('again', 'Repeat password', 'password', 'new-password')}
          {setup && keyRequired && field('setupKey', 'Setup key', 'password', 'off')}
          {error && <div className="msg" role="alert" style={{ margin: 0 }}>{error}</div>}
          <button className="btn" type="submit" disabled={busy}>{setup ? 'Create account' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}
