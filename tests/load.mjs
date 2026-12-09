// Simulates many students submitting through the real HTTP API.
// Usage: node tests/load.mjs [baseUrl] [students]
// Needs ADMIN_EMAIL / ADMIN_PASSWORD (read from .env.local) to create a test batch.
import { readFileSync } from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const N = Number(process.argv[3] ?? 300);
const env = Object.fromEntries(
  (() => {
    try {
      return readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]);
    } catch {
      return [];
    }
  })(),
);
const email = process.env.ADMIN_EMAIL ?? env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD ?? env.ADMIN_PASSWORD;

async function call(path, body, cookie) {
  const res = await fetch(BASE + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res;
}

function fillAnswers(level, faculty, i) {
  const a = {};
  for (const s of level.sections)
    for (const q of s.questions) {
      const score = (i % 5) + 1;
      if (q.type === "single") a[q.id] = q.options[i % q.options.length];
      if (q.type === "multi") a[q.id] = [q.options[i % q.options.length]];
      if (q.type === "grid") {
        const cols = q.columns?.length ?? 5;
        a[q.id] = Object.fromEntries(q.rows.map((r) => [r, Math.min(score, cols)]));
        if (q.nameField) a[q.id + "__name"] = q.nameField.source === "faculty" ? faculty[i % faculty.length] : "Counsellor A";
      }
      if (q.type === "matrix")
        a[q.id] = Object.fromEntries(q.rows.map((r, j) => [r, (i + j) % 4 === 0 ? "skip" : Object.fromEntries(q.columns.map((c) => [c, score]))]));
      if (q.type === "text") a[q.id] = `Answer ${i}: more practical sessions and internet connectivity please.`;
      if (q.type === "names" && q.source === "faculty") a[q.id] = [faculty[i % faculty.length]];
      if (q.type === "pledge") a[q.id] = true;
    }
  return a;
}

const login = await call("/api/auth/login", { email, password });
if (!login.ok) throw new Error("Admin login failed: " + (await login.text()));
const cookie = login.headers.get("set-cookie").split(";")[0];
const batchName = `Load test ${Date.now() % 100000}`;
const created = await call("/api/admin/batches", { name: batchName }, cookie);
const { id: batchId } = await created.json();
await fetch(`${BASE}/api/admin/batches/${batchId}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json", Cookie: cookie },
  body: JSON.stringify({ openLevels: ["progress"] }),
});

const times = [];
let ok = 0;
const failures = {};
const t0 = Date.now();
await Promise.all(
  Array.from({ length: N }, async (_, i) => {
    const name = `Load Student ${i}`;
    const s = Date.now();
    try {
      const formRes = await call("/api/form", { batchId, name });
      if (!formRes.ok) throw new Error(`form ${formRes.status}`);
      const form = await formRes.json();
      const res = await call("/api/responses", {
        batchId,
        level: form.level.id,
        name,
        answers: fillAnswers(form.level, form.settings.faculty, i),
      });
      if (res.status !== 201) throw new Error(`submit ${res.status} ${(await res.text()).slice(0, 120)}`);
      ok++;
    } catch (e) {
      failures[e.message] = (failures[e.message] ?? 0) + 1;
    }
    times.push(Date.now() - s);
  }),
);
times.sort((a, b) => a - b);
const p = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
console.log(`${ok}/${N} students submitted in ${((Date.now() - t0) / 1000).toFixed(1)}s (all at once)`);
console.log(`per student (open form + submit): median ${p(0.5)} ms, 95th ${p(0.95)} ms, slowest ${times.at(-1)} ms`);
if (Object.keys(failures).length) console.log("failures:", failures);
const dup = await call("/api/form", { batchId, name: "Load Student 0" });
console.log(`same name again → ${dup.status} (expected 409)`);
const xl = await fetch(`${BASE}/api/admin/export?level=progress&batch=${batchId}`, { headers: { Cookie: cookie } });
console.log(`Excel export → ${xl.status}, ${(await xl.arrayBuffer()).byteLength} bytes`);
process.exit(ok === N ? 0 : 1);
