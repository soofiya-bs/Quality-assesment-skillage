'use client';

import { useState } from 'react';
import { api } from '@/lib/fetch-json';
import { Head } from './ui';

interface TeamData { me: string; admins: { id: string; name: string; email: string }[] }

export function Team({ initial }: { initial: TeamData }) {
  const [team, setTeam] = useState(initial);
  const [add, setAdd] = useState({ name: '', email: '', password: '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [msg, setMsg] = useState({ at: '', text: '', ok: false });

  async function act(at: string, work: () => Promise<string>) {
    try { setMsg({ at, text: await work(), ok: true }); } catch (e) { setMsg({ at, text: (e as Error).message, ok: false }); }
  }
  const note = (at: string) => msg.at === at && msg.text && <div className={msg.ok ? 'note' : 'msg'} style={{ margin: 0 }} role="status">{msg.text}</div>;
  const input = (label: string, type: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <label className="f"><span>{label}</span><input className="inp" type={type} required value={value} autoComplete={autoComplete} onChange={(e) => set(e.target.value)} /></label>
  );

  return (
    <>
      <Head title="Team">Everyone here can change the form, read responses and add other admins.</Head>
      <div className="card">
        <div className="scroll"><table>
          <thead><tr><th>Name</th><th>Email</th><th /></tr></thead>
          <tbody>{team.admins.map((a) => (
            <tr key={a.id}><td><b>{a.name}</b>{a.id === team.me && <span className="soft"> (you)</span>}</td><td>{a.email}</td>
              <td><div className="acts">{a.id !== team.me && <button type="button" className="mini red" onClick={() => {
                if (confirm(`Remove ${a.name}? They will be signed out.`)) void act('list', async () => { setTeam(await api<TeamData>(`/api/admin/team/${a.id}`, 'DELETE')); return `${a.name} was removed.`; });
              }}>Remove</button>}</div></td></tr>
          ))}</tbody>
        </table></div>
        {note('list')}
      </div>
      <form className="card items" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void act('add', async () => {
        setTeam(await api<TeamData>('/api/admin/team', 'POST', add)); setAdd({ name: '', email: '', password: '' }); return `${add.name} can now sign in.`; }); }}>
        <h2>Add an admin</h2>
        <div className="grid2">{input('Name', 'text', add.name, (v) => setAdd({ ...add, name: v }), 'off')}{input('Email', 'email', add.email, (v) => setAdd({ ...add, email: v }), 'off')}</div>
        {input('First password (8 characters or more)', 'password', add.password, (v) => setAdd({ ...add, password: v }), 'new-password')}
        {note('add')}
        <div><button type="submit" className="btn">Add admin</button></div>
      </form>
      <form className="card items" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void act('pw', async () => {
        await api('/api/admin/password', 'POST', pw); setPw({ current: '', next: '' }); return 'Your password was changed. Other devices were signed out.'; }); }}>
        <h2>Change your password</h2>
        <div className="grid2">{input('Current password', 'password', pw.current, (v) => setPw({ ...pw, current: v }), 'current-password')}{input('New password', 'password', pw.next, (v) => setPw({ ...pw, next: v }), 'new-password')}</div>
        {note('pw')}
        <div><button type="submit" className="btn">Change password</button></div>
      </form>
    </>
  );
}
