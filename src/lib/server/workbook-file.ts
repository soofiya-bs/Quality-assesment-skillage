import { createWriteStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DATABASE_URL, isLocalDb } from '../db';
import { writeWorkbook } from './workbook';

/**
 * On an academy computer, keeps "Feedback Responses.xlsx" beside the database up to date.
 * Hosted sites set AUTO_WORKBOOK=0: nobody can open a file on the server, so admins download it instead.
 */
const enabled = isLocalDb && process.env.AUTO_WORKBOOK !== '0';
const FIRST = 2_000, GAP = 60_000, RETRY = 10_000; // at most one rebuild a minute, however many students submit

const state = globalThis as unknown as { skillageBook?: { timer?: NodeJS.Timeout; busy?: boolean; again?: boolean; warned?: boolean; last?: number } };
const s = (state.skillageBook ??= {});

export function scheduleWorkbook() {
  if (!enabled) return;
  if (s.busy) s.again = true;
  else if (!s.timer) later(Math.max(FIRST, (s.last ?? 0) + GAP - Date.now()));
}

function later(ms: number) {
  s.timer = setTimeout(() => { s.timer = undefined; void write(); }, ms);
  s.timer.unref();
}

async function write() {
  s.busy = true; s.again = false;
  const file = join(dirname(DATABASE_URL.slice(5)), 'Feedback Responses.xlsx'), temp = `${file}.tmp`;
  let failed = false;
  try {
    const out = createWriteStream(temp);
    const closed = new Promise<void>((ok, bad) => { out.on('close', () => ok()); out.on('error', bad); });
    await Promise.all([writeWorkbook(out), closed]);
    await rename(temp, file);
    s.last = Date.now(); s.warned = false;
  } catch (e) {
    failed = true; // usually: the workbook is open in Excel. Responses are safe in the database.
    await rm(temp, { force: true }).catch(() => {});
    if (!s.warned) console.warn(`Could not update "${file}" (${(e as Error).message}). Close it in Excel; retrying.`);
    s.warned = true;
  } finally {
    s.busy = false;
    if (failed) later(RETRY); else if (s.again) scheduleWorkbook();
  }
}
