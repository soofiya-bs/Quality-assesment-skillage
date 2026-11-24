// Simulates students: opens the form and submits a full level, many at once.
//   node tests/load.mjs [base URL] [students] [batch count] [seconds over which they arrive]
// Use only against a throwaway database: every response is saved.
const [base = 'http://localhost:3002', students = '300', batchCount = '12', spread = '0'] = process.argv.slice(2);
const N = Number(students), B = Number(batchCount);

const form = await (await fetch(`${base}/api/form`)).json();
const sentence = 'The sessions were clear and practical, and the faculty explained every topic with real examples. ';

function fill(level) {
  const a = {};
  for (const s of level.sections) for (const q of s.questions) for (const p of q.parts) {
    const k = `${q.id}.${p.k}`, rate = () => String(1 + Math.floor(Math.random() * 5));
    if (p.type === 'single') a[k] = p.options[Math.floor(Math.random() * p.options.length)];
    else if (p.type === 'multi') a[k] = [p.options[0]];
    else if (p.type === 'matrix') for (const r of p.rows) a[`${k}.${r.key}`] = p.scale[Math.floor(Math.random() * p.scale.length)];
    else if (p.type === 'grid') for (const r of p.rows) for (const c of p.cols) a[`${k}.${r.key}.${c.key}`] = rate();
    else if (p.type === 'list') a[`${k}.1`] = 'Name';
    else if (p.type === 'subjects') for (let i = 1; i <= p.count; i++) { a[`${k}.${i}.name`] = `Subject ${i}`; a[`${k}.${i}.rating`] = rate(); }
    else if (p.type === 'check') a[k] = 'Agreed';
    else if (p.type === 'date') a[k] = '2026-11-24';
    else a[k] = p.type === 'text' ? sentence.repeat(3) : 'Name';
  }
  return a;
}

const times = { page: [], submit: [] };
let failed = 0, retries = 0, firstError = '';
const reasons = {};
/** Retries like the real page does. */
async function persist(work) {
  for (let n = 1; ; n++) {
    try { return await work(); } catch (e) {
      const why = e.cause?.code ?? e.message;
      reasons[why] = (reasons[why] ?? 0) + 1;
      if (n >= 4) throw e;
      retries++;
      await new Promise((r) => setTimeout(r, n * 2000 + Math.random() * 2000));
    }
  }
}
const timed = async (kind, work) => { const t = performance.now(); const r = await work(); times[kind].push(performance.now() - t); return r; };
const started = performance.now();
for (const level of form.levels) {
  await Promise.all(Array.from({ length: N }, async (_, i) => {
    await new Promise((r) => setTimeout(r, Math.random() * Number(spread) * 1000));
    const id = crypto.randomUUID();
    try {
      await timed('page', () => persist(async () => { await (await fetch(`${base}/`)).text(); await (await fetch(`${base}/api/form`)).text(); }));
      const r = await timed('submit', () => persist(async () => (await fetch(`${base}/api/responses`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: form.version, id, batch: `LOAD-${i % B}`, level: level.id, date: '2026-11-24', answers: fill(level) }) })).json()));
      if (!r.ok) throw new Error(r.error);
    } catch (e) { failed++; firstError ||= e.message; }
  }));
}
const stat = (t) => { t.sort((a, b) => a - b); const at = (p) => `${Math.round(t[Math.min(t.length - 1, Math.floor(t.length * p))])} ms`; return `half within ${at(0.5)}, 95% within ${at(0.95)}, slowest ${at(1)}`; };
console.log(`${N} students at once, ${form.levels.length} levels: ${times.submit.length - failed} saved, ${failed} failed ${firstError}; ${retries} retries ${JSON.stringify(reasons)}`);
console.log(`Total ${((performance.now() - started) / 1000).toFixed(1)} s\nPage:   ${stat(times.page)}\nSubmit: ${stat(times.submit)}`);
