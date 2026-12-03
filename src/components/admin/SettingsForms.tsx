"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

export function ListEditor({ field, title, help, initial }: { field: string; title: string; help: string; initial: string[] }) {
  const router = useRouter();
  const [text, setText] = useState(initial.join("\n"));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = text.trim() !== initial.join("\n");

  async function save() {
    setBusy(true);
    const res = await api("PUT", "/api/admin/settings", { [field]: text.split("\n") });
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error ?? "Could not save." });
    if (res.ok) router.refresh();
  }

  return (
    <div className="card pad">
      <h3>{title}</h3>
      <p className="muted small">{help}</p>
      <textarea rows={Math.max(6, Math.min(16, initial.length + 1))} value={text} onChange={(e) => { setText(e.target.value); setMsg(null); }} />
      <div className="row-actions">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={busy || !dirty}>
          Save
        </button>
        {msg && <span className={msg.ok ? "ok-text" : "err-text"}>{msg.text}</span>}
      </div>
    </div>
  );
}

export function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await api("POST", "/api/admin/password", { current, next });
    setMsg(res.ok ? { ok: true, text: "Password changed. Other devices were signed out." } : { ok: false, text: res.error ?? "Could not change it." });
    if (res.ok) {
      setCurrent("");
      setNext("");
    }
  }

  return (
    <form className="card pad narrow" onSubmit={submit}>
      <h3>Change password</h3>
      <label className="field">
        <span>Current password</span>
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      </label>
      <label className="field">
        <span>New password (10+ characters)</span>
        <input type="password" autoComplete="new-password" minLength={10} value={next} onChange={(e) => setNext(e.target.value)} required />
      </label>
      <div className="row-actions">
        <button className="btn btn-primary btn-sm">Change password</button>
        {msg && <span className={msg.ok ? "ok-text" : "err-text"}>{msg.text}</span>}
      </div>
    </form>
  );
}
