import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { isLocalDb } from '@/lib/db';
import { FormError } from '@/lib/form/clean';
import { adminRoute } from '@/lib/server/api';
import { copyDatabase } from '@/lib/server/backup';

export const GET = adminRoute(async () => {
  if (!isLocalDb) throw new FormError('This database is backed up by its host.');
  const dir = await mkdtemp(join(tmpdir(), 'skillage-')), file = join(dir, 'backup.db');
  await copyDatabase(file);
  const stream = createReadStream(file);
  stream.on('close', () => { void rm(dir, { recursive: true, force: true }).catch(() => {}); });
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers: {
    'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="skillage-backup-${new Date().toISOString().slice(0, 10)}.db"`,
  } });
});
