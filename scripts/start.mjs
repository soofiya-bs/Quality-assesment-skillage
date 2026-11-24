// Starts the app: prepares the database, builds if needed, then serves it.
//   npm start              this computer only
//   npm run start:wifi     also phones and computers on the same Wi-Fi
//   npm run start:hosted   on a hosting service
import { spawnSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

if (existsSync('.env')) process.loadEnvFile('.env');
const mode = process.argv[2] ?? 'local', hosted = mode === 'hosted', wifi = mode === 'wifi';
const port = process.env.PORT || '3000';
const run = (args) => spawnSync(process.execPath, args, { stdio: 'inherit' });

if (run(['node_modules/tsx/dist/cli.mjs', 'scripts/migrate.ts']).status !== 0) process.exit(1);
if (!existsSync('.next/BUILD_ID') && run(['node_modules/next/dist/bin/next', 'build']).status !== 0) process.exit(1);

if (!hosted) {
  console.log(`\nStudent form: http://localhost:${port}\nAdmin panel:  http://localhost:${port}/admin`);
  if (wifi) for (const list of Object.values(networkInterfaces())) for (const n of list ?? [])
    if (n.family === 'IPv4' && !n.internal) console.log(`On this Wi-Fi: http://${n.address}:${port}`);
}

const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', port, '-H', process.env.BIND || (mode === 'local' ? '127.0.0.1' : '0.0.0.0')], {
  stdio: 'inherit',
  env: {
    ...process.env, NODE_ENV: 'production',
    // Lets this computer create the first admin account without a setup key.
    LOCAL_SETUP: mode === 'local' ? '1' : '0',
    // Nobody can open a file on a hosting service, so admins download the workbook instead.
    AUTO_WORKBOOK: hosted ? '0' : '1',
  },
});
server.on('exit', (code) => process.exit(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.kill(s));
