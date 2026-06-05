/**
 * Starts module-federation remote preview servers when they are not already up.
 * Keep `cwd` in sync with `packagePath` in `src/micro-frontends/registry.ts`.
 */
import { spawn } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** @type {Array<{ cwd: string; entryUrl: string; label: string }>} */
const REMOTES = [
  {
    label: '312826_canvas-enterprise-memory',
    cwd: resolve(webRoot, '../../312826_canvas-enterprise-memory/web'),
    entryUrl: 'http://localhost:5174/assets/remoteEntry.js',
  },
];
async function isRemoteUp(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    return response.ok;
  } catch {
    return false;
  }
}

const toStart = [];

for (const remote of REMOTES) {
  if (await isRemoteUp(remote.entryUrl)) {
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
