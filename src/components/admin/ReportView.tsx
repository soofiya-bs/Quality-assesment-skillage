"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { composeReport, reportTitle, runs, type Block, type Narrative, type Person, type Report, type ReportDetails } from "@/lib/report";
import { createGoogleDoc, googleToken, loadGoogle } from "@/lib/google-docs";
import { api } from "./api";

type Msg = { ok: boolean; text: string; link?: string };
const EMPTY: Person = { name: "", role: "" };

export function ReportView({
  batchId,
  report,
  details: saved,
  date: today,
  ai,
  googleClientId,
}: {
  batchId: number;
  report: Report;
  details: ReportDetails;
  /** yyyy-mm-dd */
  date: string;
  ai: boolean;
  /** Set up in Vercel: turns on creating the Google Doc in one click. */
  googleClientId: string | null;
}) {
  const [students, setStudents] = useState(saved.students ? String(saved.students) : "");
  const [preparedBy, setPreparedBy] = useState<Person>(saved.preparedBy);
  const [submittedTo, setSubmittedTo] = useState<Person[]>(saved.submittedTo.length ? saved.submittedTo : [EMPTY]);
  const [date, setDate] = useState(today);
  const [narrative, setNarrative] = useState<Narrative | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Msg | null>(null);
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (googleClientId) loadGoogle();
  }, [googleClientId]);

  const count = Number(students);
  const details = useMemo<ReportDetails>(
    () => ({ students: Number.isInteger(count) && count > 0 ? count : null, preparedBy, submittedTo }),
    [count, preparedBy, submittedTo],
  );
  const blocks = useMemo(
    () => composeReport(report, details, date.split("-").reverse().join("/"), narrative ?? report.narrative),
    [report, details, date, narrative],
  );
  const title = reportTitle(report);

  const missing = [
    !details.students && "the number of students",
    !preparedBy.name.trim() && "who prepared it",
    !submittedTo.some((p) => p.name.trim()) && "who it is submitted to",
  ].filter(Boolean) as string[];
  const tooFew = details.students !== null && details.students < report.responses;

  const save = async () => {
    const res = await api("PUT", `/api/admin/reports/${batchId}`, { students: students.trim() || null, preparedBy, submittedTo });
    if (!res.ok) throw new Error(res.error);
  };

  /** Runs one action at a time and shows its result. */
  const run = (name: string, fn: () => Promise<Msg>) => async () => {
    setBusy(name);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error && e.message ? e.message : "Something went wrong. Please try again." });
    } finally {
      setBusy("");
    }
  };
  const makeFile = async () => (await import("@/lib/report-docx")).reportBlob(blocks, title);

  const oneClick = run("google", async () => {
    const token = await googleToken(googleClientId!); // first, while the click still allows a new window
    await save();
    const link = await createGoogleDoc(token, title, await makeFile());
    window.open(link, "_blank", "noopener");
    return { ok: true, text: "The Google Doc is in your Google Drive.", link };
  });

  const copy = run("copy", async () => {
    const node = page.current!;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "text/html": new Blob([node.innerHTML], { type: "text/html" }), "text/plain": new Blob([node.innerText], { type: "text/plain" }) }),
      ]);
    } catch {
      if (!copySelection(node)) throw new Error("Your browser blocked copying. Use “Download file” instead and open it in Google Docs.");
    }
    window.open("https://docs.new", "_blank", "noopener");
    await save();
    return { ok: true, text: "Copied. In the new Google Doc, press Ctrl + V to paste the report." };
  });

  const download = run("file", async () => {
    const url = URL.createObjectURL(await makeFile());
    const a = document.createElement("a");
    a.href = url;
    a.download = `Quality Check Feedback Report - ${report.batch} - ${report.levelName}.docx`.replace(/[\\/:*?"<>]+/g, "-");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    await save();
    return { ok: true, text: "Downloaded. Upload it to Google Drive and open it with Google Docs to edit it there." };
  });

  const write = run("ai", async () => {
    const res = await api("POST", "/api/admin/ai/report", { batch: batchId, level: report.levelId });
    if (!res.ok) throw new Error(res.error);
    setNarrative((res.data as { narrative: Narrative }).narrative);
    return { ok: true, text: "The AI has written the text. Please read it through before you share the report." };
  });

  const setTo = (i: number, p: Partial<Person>) => setSubmittedTo(submittedTo.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <>
      <section className="card pad report-form">
        <h2>Report details</h2>
        <div className="report-row">
          <label className="field">
            <span>No. of students in {report.batch}</span>
            <input type="number" min={1} max={1000} value={students} onChange={(e) => setStudents(e.target.value)} placeholder="e.g. 22" />
          </label>
          <label className="field">
            <span>Report date</span>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
        </div>
        <fieldset>
          <legend>Prepared by</legend>
          <div className="report-row">
            <input type="text" maxLength={80} aria-label="Prepared by: name" placeholder="Name" value={preparedBy.name} onChange={(e) => setPreparedBy({ ...preparedBy, name: e.target.value })} />
            <input type="text" maxLength={80} aria-label="Prepared by: designation" placeholder="Designation, e.g. Student Relation Officer" value={preparedBy.role} onChange={(e) => setPreparedBy({ ...preparedBy, role: e.target.value })} />
          </div>
        </fieldset>
        <fieldset>
          <legend>Submitted to</legend>
          {submittedTo.map((p, i) => (
            <div className="report-row" key={i}>
              <input type="text" maxLength={80} aria-label={`Submitted to ${i + 1}: name`} placeholder="Name" value={p.name} onChange={(e) => setTo(i, { name: e.target.value })} />
              <input type="text" maxLength={80} aria-label={`Submitted to ${i + 1}: designation`} placeholder="Designation, e.g. Academic Head" value={p.role} onChange={(e) => setTo(i, { role: e.target.value })} />
              <button type="button" className="icon-btn danger" disabled={submittedTo.length === 1} onClick={() => setSubmittedTo(submittedTo.filter((_, j) => j !== i))} aria-label={`Remove person ${i + 1}`} title="Remove">
                ✕
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" disabled={submittedTo.length >= 10} onClick={() => setSubmittedTo([...submittedTo, EMPTY])}>
            + Add person
          </button>
        </fieldset>
        {tooFew && <p className="err-text">There are {report.responses} responses, which is more than {details.students} students. Please check the number.</p>}
        {missing.length > 0 && <p className="muted small">Still to fill in: {missing.join(", ")}. Anything left empty shows as a blank line in the report.</p>}

        <div className="report-actions">
          {googleClientId ? (
            <button className="btn btn-primary" disabled={!!busy} onClick={oneClick}>
              {busy === "google" ? "Creating…" : "Create Google Doc"}
            </button>
          ) : (
            <button className="btn btn-primary" disabled={!!busy} onClick={copy}>
              {busy === "copy" ? "Copying…" : "Copy & open Google Docs"}
            </button>
          )}
          <button className="btn btn-ghost" disabled={!!busy} onClick={download}>
            {busy === "file" ? "Preparing…" : "Download file"}
          </button>
          {ai && (
            <button className="btn btn-ghost" disabled={!!busy} onClick={write}>
              {busy === "ai" ? "Writing… (up to a minute)" : "Write the text with AI"}
            </button>
          )}
          {narrative && (
            <button className="btn btn-ghost" disabled={!!busy} onClick={() => setNarrative(null)}>
              Undo AI text
            </button>
          )}
          <button
            className="btn btn-ghost"
            disabled={!!busy}
            onClick={run("save", async () => {
              await save();
              return { ok: true, text: "Details saved." };
            })}
          >
            Save details
          </button>
        </div>
        {msg && (
          <p className={msg.ok ? "ok-text" : "err-text"} role="status">
            {msg.text}{" "}
            {msg.link && (
              <a href={msg.link} target="_blank" rel="noreferrer">
                Open it
              </a>
            )}
          </p>
        )}
      </section>

      <h2 className="section-title">Preview</h2>
      <div className="card report-page" ref={page}>
        {blocks.map((b, i) => (
          <BlockView key={i} b={b} />
        ))}
      </div>
    </>
  );
}

/** The older way to copy, for browsers that don't allow the clipboard API. Keeps the formatting. */
function copySelection(node: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel) return false;
  sel.removeAllRanges();
  const range = document.createRange();
  range.selectNodeContents(node);
  sel.addRange(range);
  const ok = document.execCommand("copy");
  sel.removeAllRanges();
  return ok;
}

const FONT = "Lexend, Arial, sans-serif";
const Rich = ({ text }: { text: string }) => runs(text).map((r, i) => (r.bold ? <b key={i}>{r.text}</b> : <span key={i}>{r.text}</span>));

/** Styles are inline so they come along when the preview is copied into Google Docs. */
function BlockView({ b }: { b: Block }) {
  switch (b.kind) {
    case "title":
      return <h1 style={{ fontFamily: FONT, fontSize: "17pt", fontWeight: 700, textAlign: "center", margin: "0 0 4pt", color: "#000" }}>{b.text}</h1>;
    case "date":
      return <p style={{ fontFamily: FONT, fontSize: "11pt", fontWeight: 700, textAlign: "right", margin: 0, color: "#999" }}>{b.text}</p>;
    case "rule":
      return <hr style={{ border: 0, borderTop: "1pt solid #888", margin: "10pt 0 16pt" }} />;
    case "heading":
      return <h2 style={{ fontFamily: FONT, fontSize: "12.5pt", fontWeight: 700, margin: "12pt 0 6pt", color: "#000" }}>{b.text}</h2>;
    case "text":
      return (
        <p style={{ fontFamily: FONT, fontSize: "10.5pt", lineHeight: 1.45, textAlign: b.justify ? "justify" : "left", margin: b.gap ? "24pt 0 6pt" : "6pt 0", color: "#000" }}>
          <Rich text={b.text} />
        </p>
      );
    case "bullets":
      return (
        <ul style={{ margin: "4pt 0", paddingLeft: "18pt" }}>
          {b.items.map((x, i) => (
            <li key={i} style={{ fontFamily: FONT, fontSize: "10.5pt", lineHeight: 1.45, color: "#000" }}>
              <Rich text={x} />
            </li>
          ))}
        </ul>
      );
    case "table": {
      const cell = (i: number, head: boolean) =>
        ({ fontFamily: FONT, fontSize: head ? "11pt" : "10pt", fontWeight: head ? 700 : 400, textAlign: head || b.center?.includes(i) ? "center" : "left", border: "1pt solid #000", padding: "5pt 6pt", color: "#000" }) as const;
      const total = b.widths.reduce((x, y) => x + y, 0);
      return (
        <table style={{ borderCollapse: "collapse", width: `${total}%`, margin: "0 0 8pt" }}>
          <colgroup>
            {b.widths.map((w, i) => (
              <col key={i} style={{ width: `${(w / total) * 100}%` }} />
            ))}
          </colgroup>
          <tbody>
            <tr>
              {b.head.map((h, i) => (
                <th key={i} style={cell(i, true)}>
                  {h}
                </th>
              ))}
            </tr>
            {b.rows.map((r, j) => (
              <tr key={j}>
                {r.map((c, i) => (
                  <td key={i} style={cell(i, false)}>
                    <Rich text={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
  }
}
