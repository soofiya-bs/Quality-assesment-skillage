import type { LevelName } from "@/lib/form/levels";
import { THEMES, themeSources, type GroupStat, type OverallAnalysis } from "@/lib/overall";

const fmt = (n: number | null | undefined) => (n == null ? "–" : n.toFixed(2).replace(/\.?0+$/, ""));
const heat = (n: number | null) => (n === null ? "hx" : `h${Math.min(5, Math.max(1, Math.round(n)))}`);

function Bar({ value, label }: { value: number | null; label: string }) {
  return (
    <span className="bar-row">
      <span className="bar" title={label}>
        <span style={{ width: `${((value ?? 0) / 5) * 100}%` }} />
      </span>
      <span className="num">{fmt(value)}</span>
    </span>
  );
}

function ScoreTable({ groups, first, showDept, levels }: { groups: GroupStat[]; first: string; showDept?: boolean; levels: LevelName[] }) {
  return (
    <div className="table-scroll">
      <table className="mini heat">
        <thead>
          <tr>
            <th>{first}</th>
            {showDept && <th>Department</th>}
            <th className="num">Responses</th>
            {levels.map((l) => (
              <th key={l.id} className="num">
                {l.short.replace(" Level", "")}
              </th>
            ))}
            <th>Overall / 5</th>
            <th>Strongest</th>
            <th>Weakest</th>
            <th className="num">Would recommend</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.name}>
              <td>
                <strong>{g.name}</strong>
                {g.batches !== undefined && <span className="muted small"> · {g.batches} batches</span>}
              </td>
              {showDept && <td className="small">{g.department}</td>}
              <td className="num">{g.responses}</td>
              {levels.map((l) => {
                const c = g.byLevel[l.id];
                return (
                  <td key={l.id} className={`num ${heat(c.score)}`} title={`${c.n} response${c.n === 1 ? "" : "s"}`}>
                    {fmt(c.score)}
                  </td>
                );
              })}
              <td className="w-bar">
                <Bar value={g.overall} label={`${g.name}: ${fmt(g.overall)} / 5`} />
              </td>
              <td className="small">{g.strongest ?? "–"}</td>
              <td className="small">{g.weakest ?? "–"}</td>
              <td className="num">{g.recommend.pct === null ? "–" : `${fmt(g.recommend.pct)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ThemeTable({ groups, first }: { groups: GroupStat[]; first: string }) {
  return (
    <div className="table-scroll">
      <table className="mini heat">
        <thead>
          <tr>
            <th>{first}</th>
            {THEMES.map((t) => (
              <th key={t.name} className="num theme-th">
                {t.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.name}>
              <td>
                <strong>{g.name}</strong>
              </td>
              {g.themes.map((t) => (
                <td key={t.name} className={`num ${heat(t.score)}`} title={`${t.n} response${t.n === 1 ? "" : "s"}`}>
                  {fmt(t.score)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OverallView({ data }: { data: OverallAnalysis }) {
  const levels = data.levels;
  const w = data.whole;
  return (
    <section className="analysis">
      <div className="analysis-head">
        <h2>Overall analysis · all levels</h2>
        <p className="muted">
          Every rating from all four levels, grouped into themes so different levels can be compared. Scores are out of 5;
          each response counts once, and each theme counts equally within a response.
        </p>
      </div>

      <div className="tiles">
        <div className="tile card">
          <span className="tile-label">Whole Skillage</span>
          <span className="tile-value">
            {fmt(w.overall)}
            <small> / 5</small>
          </span>
          <span className="tile-note">Across all levels</span>
        </div>
        <div className="tile card">
          <span className="tile-label">Responses</span>
          <span className="tile-value">{w.responses}</span>
          <span className="tile-note">
            {levels.map((l) => `${l.short.replace(" Level", "")} ${w.byLevel[l.id].n}`).join(" · ")}
          </span>
        </div>
        <div className="tile card">
          <span className="tile-label">Would recommend Skillage</span>
          <span className="tile-value">{w.recommend.pct === null ? "–" : `${fmt(w.recommend.pct)}%`}</span>
          <span className="tile-note">Final Level students</span>
        </div>
      </div>

      {data.highlights.length > 0 && (
        <div className="card pad">
          <h3>Key findings</h3>
          <ul className="findings">
            {data.highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="two-col">
        <div className="card pad">
          <h3>Whole Skillage · by theme</h3>
          <table className="mini">
            <tbody>
              {w.themes.map((t) => (
                <tr key={t.name}>
                  <td>{t.name}</td>
                  <td className="w-bar">
                    <Bar value={t.score} label={`${t.name}: ${fmt(t.score)} / 5 from ${t.n}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card pad">
          <h3>Whole Skillage · by level</h3>
          <table className="mini">
            <tbody>
              {levels.map((l) => (
                <tr key={l.id}>
                  <td>{l.short}</td>
                  <td className="w-bar">
                    <Bar value={w.byLevel[l.id].score} label={`${l.short}: ${fmt(w.byLevel[l.id].score)} / 5`} />
                  </td>
                  <td className="num muted">{w.byLevel[l.id].n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card pad">
        <h3>By department</h3>
        <ScoreTable levels={data.levels} groups={data.departments} first="Department" />
        <h3 className="sub-h">Departments by theme</h3>
        <ThemeTable groups={data.departments} first="Department" />
      </div>

      <div className="card pad">
        <h3>By batch</h3>
        <ScoreTable levels={data.levels} groups={data.batches} first="Batch" showDept />
        <h3 className="sub-h">Batches by theme</h3>
        <ThemeTable groups={data.batches} first="Batch" />
      </div>

      {data.faculty.length > 0 && (
        <div className="card pad narrow-wide">
          <h3>Faculty · overall ranking</h3>
          <p className="muted small">From both faculty rating tables (Progress and Development levels), all six criteria.</p>
          <table className="mini">
            <tbody>
              {data.faculty.map((f) => (
                <tr key={f.name}>
                  <td>{f.name}</td>
                  <td className="w-bar">
                    <Bar value={f.avg} label={`${f.name}: ${fmt(f.avg)} / 5`} />
                  </td>
                  <td className="num muted">{f.ratings} ratings</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="card pad">
        <summary>
          <strong>Which questions make up each theme</strong>
        </summary>
        <ul className="findings">
          {themeSources().map((t) => (
            <li key={t.name}>
              <strong>{t.name}:</strong> {t.sources.join("; ")}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
