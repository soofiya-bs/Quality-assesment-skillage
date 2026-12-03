import type { Analysis, QuestionAnalysis } from "@/lib/analysis";

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const w = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <span className="bar" title={label}>
      <span style={{ width: `${w}%` }} />
    </span>
  );
}

function fmt(n: number | null, d = 2) {
  return n === null ? "–" : n.toFixed(d).replace(/\.?0+$/, "");
}

export function AnalysisView({ analysis: a, title }: { analysis: Analysis; title: string }) {
  if (!a.total) {
    return (
      <section className="card pad analysis">
        <h2>Analysis</h2>
        <p className="muted">The analysis appears here as soon as the first response arrives.</p>
      </section>
    );
  }
  return (
    <section className="analysis">
      <div className="analysis-head">
        <h2>Analysis</h2>
        <p className="muted">
          {title} · worked out automatically from {a.total} response{a.total === 1 ? "" : "s"}.
        </p>
      </div>

      <div className="tiles">
        <div className="tile card">
          <span className="tile-label">Responses</span>
          <span className="tile-value">{a.total}</span>
        </div>
        <div className="tile card">
          <span className="tile-label">Overall score</span>
          <span className="tile-value">
            {fmt(a.overall5)}
            <small> / 5</small>
          </span>
          <span className="tile-note">Average across all rated themes</span>
        </div>
        {a.facultyRanking[0] && (
          <div className="tile card">
            <span className="tile-label">Highest-rated faculty</span>
            <span className="tile-value tile-text">{a.facultyRanking[0].name}</span>
            <span className="tile-note">{fmt(a.facultyRanking[0].avg)} / 5</span>
          </div>
        )}
      </div>

      <div className="two-col">
        <div className="card pad">
          <h3>Strongest areas</h3>
          <ScoredList items={a.strengths} />
        </div>
        <div className="card pad">
          <h3>Needs attention</h3>
          <ScoredList items={a.concerns} />
        </div>
      </div>

      {a.highlights.length > 0 && (
        <div className="card pad">
          <h3>Key findings</h3>
          <ul className="findings">
            {a.highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="two-col">
        {a.byBatch.length > 0 && (
          <div className="card pad">
            <h3>By batch</h3>
            <table className="mini">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th className="num">Responses</th>
                  <th>Score / 5</th>
                </tr>
              </thead>
              <tbody>
                {a.byBatch.map((b) => (
                  <tr key={b.batch}>
                    <td>{b.batch}</td>
                    <td className="num">{b.n}</td>
                    <td>
                      <span className="bar-row">
                        <Bar value={b.score5 ?? 0} max={5} label={`${b.batch}: ${fmt(b.score5)} / 5`} />
                        <span className="num">{fmt(b.score5)}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {a.facultyRanking.length > 0 && (
          <div className="card pad">
            <h3>Faculty ranking</h3>
            <table className="mini">
              <thead>
                <tr>
                  <th>Faculty</th>
                  <th>Average / 5</th>
                  <th className="num">Ratings</th>
                </tr>
              </thead>
              <tbody>
                {a.facultyRanking.map((f) => (
                  <tr key={f.name}>
                    <td>{f.name}</td>
                    <td>
                      <span className="bar-row">
                        <Bar value={f.avg} max={5} label={`${f.name}: ${fmt(f.avg)} / 5`} />
                        <span className="num">{fmt(f.avg)}</span>
                      </span>
                    </td>
                    <td className="num">{f.ratings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {a.sections.map((s) => (
        <div key={s.title} className="card pad q-analysis-section">
          <h3>{s.title}</h3>
          {s.items.map((it) => (
            <QuestionBlock key={it.q.id} it={it} />
          ))}
        </div>
      ))}
    </section>
  );
}

function ScoredList({ items }: { items: Analysis["strengths"] }) {
  if (!items.length) return <p className="muted">No clear difference from the average yet.</p>;
  return (
    <ol className="scored">
      {items.map((s, i) => (
        <li key={i}>
          <div>
            <strong>{s.label}</strong>
            <span className="muted small">{s.question}</span>
          </div>
          <span className="bar-row">
            <Bar value={s.score5} max={5} label={`${fmt(s.avg)} / ${s.outOf} from ${s.n}`} />
            <span className="num">
              {fmt(s.avg)}/{s.outOf}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function QuestionBlock({ it }: { it: QuestionAnalysis }) {
  const label = (it.q.no ? `${it.q.no}. ` : "") + it.q.label;
  return (
    <div className="qa">
      <p className="qa-label">{label}</p>
      {(it.kind === "choice" || it.kind === "multi") && (
        <>
          <table className="mini">
            <tbody>
              {it.options.map((o) => (
                <tr key={o.label}>
                  <td>{o.label}</td>
                  <td className="w-bar">
                    <span className="bar-row">
                      <Bar value={o.count} max={it.answered} label={`${o.count} of ${it.answered}`} />
                      <span className="num">{o.pct}%</span>
                    </span>
                  </td>
                  <td className="num muted">{o.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Answered by {it.answered}
            {it.kind === "choice" && it.avg !== null && ` · average ${fmt(it.avg)} / ${it.outOf}`}
            {it.kind === "multi" && " · students could pick more than one"}
          </p>
          {it.others.length > 0 && <p className="small">Other: {it.others.join("; ")}</p>}
        </>
      )}
      {it.kind === "grid" && (
        <>
          <table className="mini">
            <thead>
              <tr>
                <th />
                <th>Average</th>
                {it.columns.map((c) => (
                  <th key={c} className="num" title={c}>
                    {c.length > 3 ? c.split(" ")[0] : c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {it.rows.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className="w-bar">
                    <span className="bar-row">
                      <Bar value={r.avg ?? 0} max={it.outOf} label={`${fmt(r.avg)} / ${it.outOf} from ${r.n}`} />
                      <span className="num">{fmt(r.avg)}</span>
                    </span>
                  </td>
                  {r.dist.map((d, i) => (
                    <td key={i} className="num muted">
                      {d}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Average out of {it.outOf}; the other columns count how many chose each score.
            {it.rows.some((r) => r.na) && ` “Not attended” answers are left out of the average.`}
          </p>
          {it.names.length > 0 && (
            <p className="small">Named: {it.names.map((n) => `${n.label} (${n.count})`).join(", ")}</p>
          )}
        </>
      )}
      {it.kind === "matrix" && (
        <div className="table-scroll">
          <table className="mini heat">
            <thead>
              <tr>
                <th />
                {it.columns.map((c) => (
                  <th key={c} className="num">
                    {c}
                  </th>
                ))}
                <th className="num">Average</th>
                <th className="num">Rated by</th>
              </tr>
            </thead>
            <tbody>
              {it.rows.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  {r.avgs.map((v, i) => (
                    <td key={i} className={`num h${v === null ? "x" : Math.round(v)}`}>
                      {fmt(v, 1)}
                    </td>
                  ))}
                  <td className="num">
                    <strong>{fmt(r.avg)}</strong>
                  </td>
                  <td className="num muted">
                    {r.rated}
                    {r.skipped ? ` (+${r.skipped} skipped)` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {it.kind === "names" && (
        <p className="small">
          {it.names.length ? it.names.map((n) => `${n.label} (${n.count})`).join(", ") : <span className="muted">No names given yet.</span>}
        </p>
      )}
      {it.kind === "text" && (
        <p className="small">
          <span className="muted">{it.answered} written answer{it.answered === 1 ? "" : "s"} (in the sheet above).</span>
          {it.terms.length > 0 && (
            <>
              {" "}
              Most mentioned:{" "}
              {it.terms.map((t) => (
                <span key={t.term} className="term">
                  {t.term} <b>{t.count}</b>
                </span>
              ))}
            </>
          )}
        </p>
      )}
      {it.kind === "pledge" && (
        <p className="small">
          Ticked by {it.answered} ({it.pct}%)
        </p>
      )}
    </div>
  );
}
