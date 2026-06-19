/**
 * Full-pipeline E2E (opt-in).
 *
 * Generates a real consumer workspace + plugin from the CLI, installs it, and
 * runs `vite build` — proving the generated artifacts actually resolve and
 * compile end-to-end (aliases, CanvasProvider export, auto-discovery glob,
 * design-token CSS, the plugin route).
 *
 * Skipped by default because it runs `pnpm install` + a Vite build (slow,
 * needs the pnpm store). Run it explicitly:
 *
 *   pnpm test:e2e          # CANVAS_E2E=1 vitest run tests/e2e
 *
 * It is a regression net for the whole "canvas new workspace → new plugin →
 * install → build" flow that the unit tests in tests/cli only check statically.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { spawnSync } from 'child_process';

const ROOT = resolve(__dirname, '../..');
const CLI = join(ROOT, 'packages/cli/src/index.ts');

const RUN = process.env.CANVAS_E2E === '1';

function run(cmd: string, args: string[], cwd: string) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 240_000 });
  return r;
}

describe.skipIf(!RUN)('e2e: workspace → plugin → install → build', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'canvas-e2e-'));
  const wsName = 'e2e-ws';
  const wsDir = join(tmp, wsName);

  afterAll(() => {
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('generates, installs, and builds with the plugin wired in', () => {
    // 1. Create the workspace
    const gen = run('pnpm', ['exec', 'tsx', CLI, 'new', 'workspace', wsName, '--canvas-source', ROOT, '--outdir', tmp], ROOT);
    expect(gen.status, gen.stderr).toBe(0);
    expect(existsSync(wsDir)).toBe(true);

    // 2. Install first — this links the copied canvas packages (incl. @riai/canvas-cli's
    //    own deps) so the workspace's own CLI can run. This matches the real flow
    //    in the generator's "Done" message: cd → pnpm install → add plugins.
    const install = run('pnpm', ['install'], wsDir);
    expect(install.status, install.stderr).toBe(0);

    // 3. Scaffold a plugin into packages/ (auto-discovered — no manual wiring)
    const plug = run('pnpm', ['exec', 'tsx', join(wsDir, 'canvas/packages/cli/src/index.ts'), 'new', 'plugin', 'demo-feature', '--outdir', 'packages'], wsDir);
    expect(plug.status, plug.stderr).toBe(0);
    expect(existsSync(join(wsDir, 'packages/demo-feature-plugin/src/index.tsx'))).toBe(true);

    // 4. Re-install so the new plugin package is linked, then build.
    const install2 = run('pnpm', ['install'], wsDir);
    expect(install2.status, install2.stderr).toBe(0);

    // 5. Build the app
    // Run the FULL build (tsc -b && vite build + postbuild) — not just vite —
    // so TypeScript errors in the generated app (and the canvas source it imports)
    // are caught here, not by a user after `pnpm build`.
    const build = run('pnpm', ['run', 'build'], wsDir);
    expect(build.status, build.stderr + build.stdout).toBe(0);

    // 5. Assert the build output proves the plugin + CSS made it in
    const distAssets = join(wsDir, 'dist/assets');
    expect(existsSync(join(wsDir, 'dist/index.html')), 'index.html emitted').toBe(true);
    const files = readdirSync(distAssets);

    const jsFiles = files.filter((f) => f.endsWith('.js'));
    const cssFiles = files.filter((f) => f.endsWith('.css'));
    expect(cssFiles.length, 'design-token CSS bundled').toBeGreaterThan(0);

    const jsBundle = jsFiles.map((f) => readFileSync(join(distAssets, f), 'utf8')).join('\n');
    // The auto-discovered plugin's page content must be in the bundle.
    expect(jsBundle).toContain('Demo Feature');
    expect(jsBundle).toContain('Plugin is working');
  }, 300_000);
});
