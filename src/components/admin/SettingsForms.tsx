"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

/** Add, rename, remove and reorder entries, then save the whole list at once. */
export function ItemsEditor({
  items,
  setItems,
  noun,
}: {
  items: string[];
  setItems: (next: string[]) => void;
  noun: string;
}) {
  const [adding, setAdding] = useState("");
  const move = (i: number, d: number) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setItems(next);
  };
  const add = () => {
    const v = adding.replace(/\s+/g, " ").trim();
    if (!v) return;
    if (items.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    setItems([...items, v]);
    setAdding("");
  };
  return (
    <div className="list-edit">
      <ol>
        {items.map((it, i) => (
          <li key={i}>
            <span className="list-no">{i + 1}</span>
            <input
              type="text"
              value={it}
              maxLength={80}
              aria-label={`${noun} ${i + 1}`}
              onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" title="Move up">
              ↑
            </button>
            <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down" title="Move down">
              ↓
            </button>
            <button
              type="button"
              className="icon-btn danger"
              onClick={() => setItems(items.filter((_, j) => j !== i))}
              disabled={items.length <= 1}
              aria-label={`Remove ${it}`}
              title="Remove"
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <div className="list-add">
        <input
          type="text"
          value={adding}
          maxLength={80}
          placeholder={`Add ${noun.toLowerCase()}…`}
          aria-label={`New ${noun.toLowerCase()}`}
          onChange={(e) => setAdding(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-ghost btn-sm" onClick={add} disabled={!adding.trim()}>
          Add
        </button>
      </div>
    </div>
  );
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x.trim() === b[i]);

/** A default list in Settings (used by every batch that has no list of its own). */
export function ListEditor({ field, title, help, initial, noun = "Entry" }: { field: string; title: string; help: string; initial: string[]; noun?: string }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = !same(items, initial);

  async function save() {
    setBusy(true);
    const res = await api("PUT", "/api/admin/settings", { [field]: items });
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error ?? "Could not save." });
    if (res.ok) router.refresh();
  }

  return (
    <div className="card pad" id={field}>
      <h3>{title}</h3>
      <p className="muted small">{help}</p>
      <ItemsEditor items={items} setItems={(n) => (setItems(n), setMsg(null))} noun={noun} />
      <div className="row-actions">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={busy || !dirty}>
          Save
        </button>
        {dirty && (
          <button className="btn btn-ghost btn-sm" onClick={() => setItems(initial)} disabled={busy}>
            Undo changes
          </button>
        )}
        {msg && <span className={msg.ok ? "ok-text" : "err-text"}>{msg.text}</span>}
      </div>
    </div>
  );
}

/** One batch's own version of a list, or "uses the default". */
export function BatchListEditor({
  batchId,
  field,
  title,
  help,
  noun,
  defaults,
  own,
}: {
  batchId: number;
  field: string;
  title: string;
  help: string;
  noun: string;
  defaults: string[];
  own: string[] | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(own !== null);
  const [items, setItems] = useState(own ?? defaults);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const base = own ?? defaults;
  const dirty = own === null ? editing : !same(items, own);

  async function send(value: string[] | null) {
    setBusy(true);
    const res = await api("PATCH", `/api/admin/batches/${batchId}`, { lists: { [field]: value } });
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: value ? "Saved for this batch." : "This batch uses the default list again." } : { ok: false, text: res.error ?? "Could not save." });
    if (res.ok) router.refresh();
    return res.ok;
  }

  return (
    <div className="card pad">
      <div className="list-head">
        <h3>{title}</h3>
        <span className={`pill ${own ? "pill-own" : ""}`}>{own ? "This batch’s own list" : "Default list"}</span>
      </div>
      <p className="muted small">{help}</p>
      {editing ? (
        <ItemsEditor items={items} setItems={(n) => (setItems(n), setMsg(null))} noun={noun} />
      ) : (
        <ol className="list-plain">
          {defaults.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ol>
      )}
      <div className="row-actions">
        {editing ? (
          <>
            <button className="btn btn-primary btn-sm" onClick={() => send(items)} disabled={busy || !dirty}>
              Save for this batch
            </button>
            {own === null ? (
              <button className="btn btn-ghost btn-sm" onClick={() => (setEditing(false), setItems(defaults))} disabled={busy}>
                Cancel
              </button>
            ) : (
              <>
                {dirty && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setItems(base)} disabled={busy}>
                    Undo changes
                  </button>
                )}
                <button
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirm("Use the default list for this batch again? This batch’s own list will be removed.")) return;
                    if (await send(null)) (setEditing(false), setItems(defaults));
                  }}
                >
                  Use default list
                </button>
              </>
            )}
          </>
        ) : (
          <button className="btn btn-ghost btn-sm" onClick={() => (setEditing(true), setMsg(null))}>
            Change for this batch
          </button>
        )}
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
