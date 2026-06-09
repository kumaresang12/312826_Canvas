/**
 * Starts module-federation remote preview servers when they are not already up.
 * Keep `cwd` in sync with `packagePath` in `src/micro-frontends/registry.ts`.
 */
import { spawn } from 'child_process';
import { connect } from 'net';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** @type {Array<{ cwd: string; entryUrl: string; healthPort: number; label: string }>} */
const REMOTES = [
  {
    label: '312826_canvas-enterprise-memory',
    cwd: resolve(webRoot, '../../312826_canvas-enterprise-memory/web'),
    entryUrl: 'http://localhost:5174/assets/remoteEntry.js',
    healthPort: 5174,
  },
];

/** Check whether the remote preview server is listening (avoids HTTP fetch for CodeQL). */
function isRemoteUp(port, host = '127.0.0.1', timeoutMs = 4000) {
  return new Promise((resolve) => {
    const socket = connect({ host, port }, () => {
      socket.end();
      resolve(true);
    });

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      resolve(false);
    });

    socket.on('error', () => resolve(false));
  });
}

const toStart = [];

for (const remote of REMOTES) {
  if (await isRemoteUp(remote.healthPort)) {
    console.log(`[mf] Already running (${remote.label}): ${remote.entryUrl}`);
    continue;
  }
  toStart.push(remote);
}

if (toStart.length === 0) {
  process.exit(0);
}

for (const remote of toStart) {
  console.log(`[mf] Starting ${remote.label} → ${remote.entryUrl}`);
  spawn('npm', ['run', 'serve:remote'], {
    cwd: remote.cwd,
    stdio: 'inherit',
    shell: true,
  });
}

// Keep this process alive while preview servers run.
await new Promise(() => {});
