"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./api";

type Saved = { text: string; createdAt: string; current: boolean };
type Turn = { role: "user" | "assistant"; content: string; source?: Source };
type Source = "ai" | "rules";

type Props = {
  level: string;
  batch?: number;
  label: string;
  enabled: boolean;
  total: number;
  saved: Saved | null;
  /** Demo page: sample data, never saved. */
  demo?: boolean;
};

// ---- Very small renderer for the AI's "## heading / - bullet / **bold**" text (no HTML injection). ----
function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

function AiText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^[-*•]\s+/.test(line)) {
      list.push(line.replace(/^[-*•]\s+/, ""));
      continue;
    }
    flush();
    if (!line) continue;
    if (/^#{1,4}\s+/.test(line)) blocks.push(<h3 key={blocks.length}>{line.replace(/^#{1,4}\s+/, "")}</h3>);
    else blocks.push(<p key={blocks.length}>{inline(line)}</p>);
  }
  flush();
  return <div className="ai-text">{blocks}</div>;
}

// ---- Browser speech: recognition (voice in) and synthesis (voice out). Free, no server. ----
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

function makeRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

function plainForSpeech(text: string) {
  return text.replace(/\*\*/g, "").replace(/^#{1,4}\s+/gm, "").replace(/^[-*•]\s+/gm, "").replace(/\s+/g, " ").trim();
}

function speak(text: string, onEnd?: () => void) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(plainForSpeech(text));
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang === "en-IN") ?? voices.find((v) => v.lang.startsWith("en"));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "en-IN";
  u.rate = 1;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  synth.speak(u);
}

function SourceNote({ source }: { source?: Source }) {
  if (!source) return null;
  return (
    <p className="ai-source">
      {source === "ai"
        ? "Written by the AI from the sample data."
        : "Demo answer: worked out from the statistics, without AI. With your OpenAI key, the AI writes it instead."}
    </p>
  );
}

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));

const EXAMPLES: Record<string, string[]> = {
  all: ["Which batch needs the most attention?", "How do the two departments compare?", "Which theme is weakest and why?"],
  level: ["What are students most unhappy about?", "Which faculty are rated highest?", "Summarise the written comments in three points."],
};

export function AiPanel({ level, batch, label, enabled, total, saved, demo = false }: Props) {
  const [summary, setSummary] = useState<Saved | null>(saved);
  const [summarySource, setSummarySource] = useState<Source | undefined>();
  const [busy, setBusy] = useState<"summary" | "ask" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // A new view (level or batch) starts fresh.
  useEffect(() => {
    setSummary(saved);
    setSummarySource(undefined);
    setTurns([]);
    setError(null);
  }, [level, batch, saved]);

  useEffect(() => {
    setCanListen(!!makeRecognition());
    window.speechSynthesis?.getVoices(); // loads the voice list early in Chrome
    return () => {
      recRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  // Braces matter: newer browsers return a Promise from scrollIntoView, and React must not get it back.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length]);

  async function makeSummary(refresh: boolean) {
    setBusy("summary");
    setError(null);
    const r = await api("POST", "/api/admin/ai/summary", { level, batch, refresh, demo });
    setBusy(null);
    if (!r.ok) return setError(r.error ?? "Could not write the summary.");
    const d = r.data as { summary: Saved; source?: Source };
    setSummary(d.summary);
    setSummarySource(d.source);
  }

  async function send(q: string, spoken: boolean) {
    const text = q.trim();
    if (text.length < 3 || busy) return;
    setBusy("ask");
    setError(null);
    setQuestion("");
    const history = turns.slice(-6).map(({ role, content }) => ({ role, content }));
    setTurns((t) => [...t, { role: "user", content: text }]);
    const r = await api("POST", "/api/admin/ai/ask", { level, batch, question: text, history, demo });
    setBusy(null);
    if (!r.ok) {
      setTurns((t) => t.slice(0, -1));
      setQuestion(text);
      return setError(r.error ?? "Could not answer.");
    }
    const { answer, source } = r.data as { answer: string; source?: Source };
    setTurns((t) => [...t, { role: "assistant", content: answer, source }]);
    // Questions asked by voice are answered by voice; typed ones only if the box is ticked.
    if (spoken || readAloud) {
      setSpeaking(true);
      speak(answer, () => setSpeaking(false));
    }
  }

  function listen() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = makeRecognition();
    if (!rec) return setError("Voice input isn't supported in this browser. Try Chrome or Edge, or type the question.");
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      setQuestion((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("Microphone access was blocked. Allow it in the browser's site settings.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setError("Couldn't hear that. Please try again.");
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      if (finalText.trim()) void send(finalText, true);
    };
    recRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  if (!enabled) {
    return (
      <section className="card pad ai-panel">
        <div className="ai-head">
          <h2>AI summary & questions</h2>
        </div>
        <p className="muted">
          The AI isn't set up yet. Add <code>OPENAI_API_KEY</code> in Vercel → Project → Settings → Environment Variables, then
          redeploy. Meanwhile, <a href="/admin/ai-demo">try the AI demo with sample data</a>.
        </p>
      </section>
    );
  }

  const examples = EXAMPLES[level === "all" ? "all" : "level"];

  return (
    <section className="card pad ai-panel">
      <div className="ai-head">
        <div>
          <h2>
            AI summary & questions {demo && <span className="ai-badge">Demo · sample data</span>}
          </h2>
          <p className="muted">
            {label} · from the statistics {demo ? "below" : "above"} and the students’ written comments. Student names are never sent to the AI.
          </p>
        </div>
      </div>

      {error && (
        <p className="ai-error" role="alert">
          {error}
        </p>
      )}

      <div className="ai-block">
        <div className="ai-row">
          <h3 className="ai-sub">Summary</h3>
          <div className="ai-actions">
            {summary && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => (speaking ? stopSpeaking() : (setSpeaking(true), speak(summary.text, () => setSpeaking(false))))}>
                {speaking ? "Stop reading" : "Read aloud"}
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy !== null || !total}
              onClick={() => makeSummary(!!summary)}
            >
              {busy === "summary" ? "Writing…" : summary ? "Write again" : "Write summary"}
            </button>
          </div>
        </div>
        {!total ? (
          <p className="muted">There are no responses in this view yet.</p>
        ) : summary ? (
          <>
            {demo && <SourceNote source={summarySource} />}
            <p className="muted small">
              Written {when(summary.createdAt)}
              {!summary.current && " · new responses have arrived since. Click “Write again” to include them."}
            </p>
            <AiText text={summary.text} />
          </>
        ) : (
          <p className="muted">Click “Write summary” for a short report: what works, what needs attention, and what to do next.</p>
        )}
      </div>

      <div className="ai-block">
        <h3 className="ai-sub">Ask about this data</h3>
        {turns.length > 0 && (
          <div className="ai-chat">
            {turns.map((t, i) => (
              <div key={i} className={`ai-msg ai-${t.role}`}>
                {t.role === "assistant" ? <AiText text={t.content} /> : <p>{t.content}</p>}
                {t.role === "assistant" && demo && <SourceNote source={t.source} />}
              </div>
            ))}
            {busy === "ask" && <div className="ai-msg ai-assistant muted">Thinking…</div>}
            <div ref={endRef} />
          </div>
        )}
        <form
          className="ai-ask"
          onSubmit={(e) => {
            e.preventDefault();
            void send(question, false);
          }}
        >
          {canListen && (
            <button
              type="button"
              className={`btn btn-sm ai-mic${listening ? " on" : ""}`}
              onClick={listen}
              disabled={busy !== null || !total}
              aria-label={listening ? "Stop listening" : "Ask by voice"}
              title={listening ? "Stop listening" : "Ask by voice"}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
              </svg>
              {listening ? "Listening…" : "Speak"}
            </button>
          )}
          <input
            type="text"
            aria-label="Question about this data"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={listening ? "Listening… ask your question" : "Type a question, or press Speak"}
            maxLength={500}
            disabled={!total}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null || question.trim().length < 3}>
            {busy === "ask" ? "…" : "Ask"}
          </button>
        </form>
        <div className="ai-foot">
          <div className="ai-examples">
            {examples.map((q) => (
              <button key={q} type="button" className="ai-example" disabled={busy !== null || !total} onClick={() => void send(q, false)}>
                {q}
              </button>
            ))}
          </div>
          <label className="ai-toggle">
            <input type="checkbox" checked={readAloud} onChange={(e) => (setReadAloud(e.target.checked), e.target.checked || stopSpeaking())} />
            Read typed answers aloud too
          </label>
          {speaking && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={stopSpeaking}>
              Stop reading
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
