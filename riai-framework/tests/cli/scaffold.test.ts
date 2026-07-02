/**
 * CLI Scaffold Tests
 *
 * Integration tests for the @riai/canvas-cli and @riai/canvas-create-app scaffold tools.
 * These tests run the actual CLI scripts in a temporary directory and verify
 * the generated file structure and content.
 *
 * Every test:
 *   1. Creates a fresh temp directory
 *   2. Runs the CLI via `tsx packages/cli/src/index.ts` or `create-app/src/index.ts`
 *   3. Asserts the generated files exist and contain the expected content
 *   4. Cleans up the temp directory
 */

import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { spawnSync } from 'child_process';

const ROOT       = resolve(__dirname, '../..');
const CLI        = join(ROOT, 'packages/cli/src/index.ts');
const CREATE_APP = join(ROOT, 'packages/create-app/src/index.ts');

// temp dirs created per-test, cleaned up in afterEach
const temps: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'canvas-cli-test-'));
  temps.push(dir);
  return dir;
}

function runCli(script: string, args: string[], cwd: string) {
  return spawnSync('pnpm', ['exec', 'tsx', script, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 30_000,
    // On Windows, .cmd wrappers (pnpm.cmd, tsx.cmd) require shell:true to be
    // found via PATH. No-op on macOS/Linux.
    shell: process.platform === 'win32',
  });
}

function readJson(path: string) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

afterEach(() => {
  for (const dir of temps.splice(0)) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
});

// ─── canvas new plugin ────────────────────────────────────────────────────────

describe('canvas new plugin', () => {
  it('scaffolds all expected files', () => {
    const outDir = makeTempDir();
    const result = runCli(CLI, ['new', 'plugin', 'my-feature', '--outdir', outDir], ROOT);

    expect(result.status, result.stderr).toBe(0);

    const pluginDir = join(outDir, 'my-feature-plugin');
    expect(existsSync(pluginDir), 'plugin directory created').toBe(true);

    const expectedFiles = [
      'package.json',
      'plugin.config.json',
      'vite.config.ts',
      'index.html',
      'tsconfig.json',
      'src/index.tsx',
      'src/pages/MyFeaturePage.tsx',
      'README.md',
    ];
    for (const f of expectedFiles) {
      expect(existsSync(join(pluginDir, f)), `${f} exists`).toBe(true);
    }
  });

  it('plugin can be built as a Module Federation remote (index.html entry + createPluginConfig)', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'remote-able', '--outdir', outDir], ROOT);
    // The remote build (vite) needs an HTML entry; createPluginConfig emits remoteEntry.js.
    const html = readFileSync(join(outDir, 'remote-able-plugin/index.html'), 'utf8');
    expect(html).toContain('/src/index.tsx');
    const pkg = readJson(join(outDir, 'remote-able-plugin/package.json'));
    // createPluginConfig needs these to build the MF remote
    expect(pkg.devDependencies['@module-federation/vite']).toBeDefined();
    expect(pkg.devDependencies['@vitejs/plugin-react']).toBeDefined();
  });

  it('package.json has correct name and @riai/canvas-contracts dep', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'auth-panel', '--outdir', outDir], ROOT);

    const pkg = readJson(join(outDir, 'auth-panel-plugin/package.json'));
    expect(pkg.name).toBe('@riai/canvas-auth-panel');
    expect(pkg.dependencies['@riai/canvas-contracts']).toBeDefined();
    expect(pkg.devDependencies?.['@riai/canvas-federation']).toBeDefined();
    // Must NOT depend on @riai/canvas-shell (architectural rule)
    expect(pkg.dependencies?.['@riai/canvas-shell']).toBeUndefined();
    expect(pkg.peerDependencies).toMatchObject({ react: expect.any(String) });
  });

  it('plugin.config.json has correct id', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'data-grid', '--outdir', outDir], ROOT);

    const config = readJson(join(outDir, 'data-grid-plugin/plugin.config.json'));
    expect(config.id).toBe('data-grid');
    expect(config.name).toBe('Data Grid');
    expect(config.version).toBe('0.0.1');
  });

  it('src/index.tsx exports a PluginModule as default', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'timeline', '--outdir', outDir], ROOT);

    const src = readFileSync(join(outDir, 'timeline-plugin/src/index.tsx'), 'utf8');
    expect(src).toContain("import type { PluginModule } from '@riai/canvas-contracts'");
    expect(src).toContain('export default plugin');
  });

  it('route declares navLabel and manifest has guestId + basePath', () => {
    // navLabel is required for the route to appear in the default shell sidebar;
    // guestId/basePath are required fields of RouteManifest.
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'reports', '--outdir', outDir], ROOT);

    const src = readFileSync(join(outDir, 'reports-plugin/src/index.tsx'), 'utf8');
    expect(src).toContain("navLabel: 'Reports'");
    expect(src).toContain("guestId: 'reports'");
    expect(src).toContain("basePath: '/reports'");
  });

  it('page component is lazy-loaded (code-split into its own chunk)', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'metrics', '--outdir', outDir], ROOT);

    const src = readFileSync(join(outDir, 'metrics-plugin/src/index.tsx'), 'utf8');
    expect(src).toContain('lazy(');
    expect(src).toContain("import('./pages/MetricsPage')");
    // The manifest still references the (lazy) component statically so routes/nav
    // are known at boot without downloading the page.
    expect(src).toContain('component: MetricsPage');
  });

  it('vite.config.ts uses createPluginConfig from @riai/canvas-federation', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'plugin', 'search', '--outdir', outDir], ROOT);

    const vite = readFileSync(join(outDir, 'search-plugin/vite.config.ts'), 'utf8');
    expect(vite).toContain("from '@riai/canvas-federation'");
    expect(vite).toContain('createPluginConfig');
  });

  it('does not overwrite an existing directory', () => {
    const outDir = makeTempDir();
    // First run — creates the plugin
    runCli(CLI, ['new', 'plugin', 'conflict', '--outdir', outDir], ROOT);
    // Second run — should fail with non-zero exit
    const result = runCli(CLI, ['new', 'plugin', 'conflict', '--outdir', outDir], ROOT);
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toMatch(/already exists/i);
  });
});

// ─── canvas new app ───────────────────────────────────────────────────────────

describe('canvas new app (create-app)', () => {
  it('scaffolds all expected files', () => {
    const outDir = makeTempDir();
    const result = runCli(CREATE_APP, ['my-dashboard', '--outdir', outDir], ROOT);

    expect(result.status, result.stderr).toBe(0);

    const appDir = join(outDir, 'my-dashboard');
    expect(existsSync(appDir), 'app directory created').toBe(true);

    const expectedFiles = [
      'package.json',
      'vite.config.ts',
      'tsconfig.json',
      'index.html',
      'src/main.tsx',
      'src/App.tsx',
      'src/plugins/index.ts',
      'src/vite-env.d.ts',
      'scripts/bundle-stats.mjs',
      'README.md',
      'AGENTS.md',
      '.github/copilot-instructions.md',
      'docs/README.md',
      'docs/architecture.md',
      'docs/building-a-plugin.md',
      'docs/customising-the-shell.md',
    ];
    for (const f of expectedFiles) {
      expect(existsSync(join(appDir, f)), `${f} exists`).toBe(true);
    }
  });

  it('package.json depends on @riai/canvas-shell, ui, and contracts', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['my-portal', '--outdir', outDir], ROOT);

    const pkg = readJson(join(outDir, 'my-portal/package.json'));
    expect(pkg.name).toBe('my-portal');
    expect(pkg.dependencies['@riai/canvas-shell']).toBeDefined();
    expect(pkg.dependencies['@riai/canvas-ui']).toBeDefined();
    expect(pkg.dependencies['@riai/canvas-contracts']).toBeDefined();
    expect(pkg.dependencies['react-router-dom']).toBeDefined();
  });

  it('App.tsx uses the built-in shell (AppRoutes, no custom layout by default)', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['crm-app', '--outdir', outDir], ROOT);

    const app = readFileSync(join(outDir, 'crm-app/src/App.tsx'), 'utf8');
    expect(app).toContain('<AppRoutes />');
    expect(app).toContain("from '@riai/canvas-shell'");
    // built-in RIAI shell by default — no hand-rolled AppLayout
    expect(app).not.toContain('AppLayout');
  });

  it('App.tsx wraps routes in CanvasProvider (auth/registry providers)', () => {
    // Regression guard: without CanvasProvider, useAuth() in the shell's routes
    // throws "useAuth must be called inside <AuthProvider>".
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['auth-app', '--outdir', outDir], ROOT);

    const app = readFileSync(join(outDir, 'auth-app/src/App.tsx'), 'utf8');
    expect(app).toContain('CanvasProvider');
    // CanvasProvider must wrap AppRoutes
    expect(app.indexOf('<CanvasProvider')).toBeLessThan(app.indexOf('<AppRoutes'));
  });

  it('App.tsx brands the built-in shell via CanvasProvider branding', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['nav-app', '--outdir', outDir], ROOT);

    const app = readFileSync(join(outDir, 'nav-app/src/App.tsx'), 'utf8');
    expect(app).toContain('branding=');
    // appName is derived from the app name ("nav-app" → "Nav App")
    expect(app).toContain("appName: 'Nav App'");
  });

  it('App.tsx mounts DevPanel dev-only with an env toggle', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['tools-app', '--outdir', outDir], ROOT);

    const app = readFileSync(join(outDir, 'tools-app/src/App.tsx'), 'utf8');
    expect(app).toContain('DevPanel');
    expect(app).toContain('import.meta.env.DEV');
    expect(app).toContain('VITE_CANVAS_DEVPANEL');
  });

  it('wires a postbuild bundle-stats script for the DevPanel Bundle tab', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['stats-app', '--outdir', outDir], ROOT);

    const pkg = readJson(join(outDir, 'stats-app/package.json'));
    expect(pkg.scripts.postbuild).toContain('bundle-stats.mjs');

    const script = readFileSync(join(outDir, 'stats-app/scripts/bundle-stats.mjs'), 'utf8');
    expect(script).toContain('bundle-stats.json');
    expect(script).toContain('gzipSync');
    // turns per-source byte buckets into subChunks for the app drill-down
    expect(script).toContain('module-buckets.json');
    expect(script).toContain('subChunks');
  });

  it('plugins/index.ts exports registerPlugins function', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['hub-app', '--outdir', outDir], ROOT);

    const plugins = readFileSync(join(outDir, 'hub-app/src/plugins/index.ts'), 'utf8');
    expect(plugins).toContain('export function registerPlugins');
  });

  it('ships consumer docs (placeholders substituted) + a `canvas` script', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['docs-app', '--outdir', outDir], ROOT);

    const appDir = join(outDir, 'docs-app');
    const readme = readFileSync(join(appDir, 'docs/README.md'), 'utf8');
    // placeholder substitution: {{APP_TITLE}} -> "Docs App"
    expect(readme).toContain('Docs App');
    expect(readme).not.toContain('{{APP_TITLE}}');
    // docs reference the stable CLI entry point
    expect(readme).toContain('pnpm canvas');

    const buildPlugin = readFileSync(join(appDir, 'docs/building-a-plugin.md'), 'utf8');
    expect(buildPlugin).toContain('pnpm canvas new plugin');

    const pkg = readJson(join(appDir, 'package.json'));
    expect(pkg.scripts.canvas).toBeDefined();
    expect(pkg.devDependencies.tsx).toBeDefined();
  });

  it('seeds AI instructions (AGENTS.md + Copilot instructions pointing at canvas)', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['ai-app', '--outdir', outDir], ROOT);

    const agents = readFileSync(join(outDir, 'ai-app/AGENTS.md'), 'utf8');
    expect(agents).toContain('canvas/AGENTS.md');
    expect(agents).toContain('ui.instructions.md');

    const copilot = readFileSync(join(outDir, 'ai-app/.github/copilot-instructions.md'), 'utf8');
    expect(copilot).toContain('AGENTS.md');
  });

  it('does not overwrite an existing directory', () => {
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['duplicate-app', '--outdir', outDir], ROOT);
    const result = runCli(CREATE_APP, ['duplicate-app', '--outdir', outDir], ROOT);
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toMatch(/already exists/i);
  });

  it('uses workspace:* refs when run inside the monorepo', () => {
    // Running from ROOT which has a pnpm-workspace.yaml → workspace refs
    const outDir = makeTempDir();
    runCli(CREATE_APP, ['workspace-app', '--outdir', outDir], ROOT);

    const pkg = readJson(join(outDir, 'workspace-app/package.json'));
    expect(pkg.dependencies['@riai/canvas-shell']).toBe('workspace:*');
  });
});

// ─── canvas list plugins ──────────────────────────────────────────────────────

describe('canvas list plugins', () => {
  it('lists the example plugins from packages/plugins/', () => {
    const result = runCli(CLI, ['list', 'plugins'], ROOT);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('hello-world-plugin');
    expect(result.stdout).toContain('kitchen-sink-plugin');
    // Should show count
    expect(result.stdout).toMatch(/Canvas plugins \(\d+\)/);
  });

  it('shows plugin ids and names', () => {
    const result = runCli(CLI, ['list', 'plugins'], ROOT);
    // hello-world-plugin has id "hello-world-plugin" in plugin.config.json
    expect(result.stdout).toContain('Hello World Plugin');
    expect(result.stdout).toContain('Contract Showcase Plugin');
  });
});

// ─── canvas help ─────────────────────────────────────────────────────────────

describe('canvas help', () => {
  it('exits 0 and prints usage', () => {
    const result = runCli(CLI, ['help'], ROOT);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('canvas new plugin');
    expect(result.stdout).toContain('canvas new app');
    expect(result.stdout).toContain('canvas list plugins');
  });

  it('prints help when called with no args', () => {
    const result = runCli(CLI, [], ROOT);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('canvas new plugin');
  });
});

// ─── canvas new workspace ─────────────────────────────────────────────────────

describe('canvas new workspace', () => {
  it('creates the expected workspace directory structure (app flattened at root)', () => {
    const outDir = makeTempDir();
    const result = runCli(
      CLI,
      ['new', 'workspace', 'test-ws', '--canvas-source', ROOT, '--outdir', outDir],
      ROOT,
    );

    expect(result.status, result.stderr).toBe(0);

    const wsDir = join(outDir, 'test-ws');
    expect(existsSync(wsDir), 'workspace dir exists').toBe(true);
    expect(existsSync(join(wsDir, 'canvas')), 'canvas/ copy exists').toBe(true);
    // App lives at the workspace root, not under packages/
    expect(existsSync(join(wsDir, 'src/App.tsx')), 'app src at root').toBe(true);
    expect(existsSync(join(wsDir, 'src/plugins/index.ts')), 'plugins registry at root').toBe(true);
    expect(existsSync(join(wsDir, 'index.html')), 'index.html at root').toBe(true);
    expect(existsSync(join(wsDir, 'vite.config.ts')), 'vite.config.ts at root').toBe(true);
    expect(existsSync(join(wsDir, 'pnpm-workspace.yaml')), 'pnpm-workspace.yaml').toBe(true);
    expect(existsSync(join(wsDir, 'package.json')), 'package.json').toBe(true);
    expect(existsSync(join(wsDir, 'README.md')), 'README.md').toBe(true);
    // AI guardrails seeded at the workspace root
    expect(existsSync(join(wsDir, 'AGENTS.md')), 'AGENTS.md').toBe(true);
    expect(
      existsSync(join(wsDir, '.github/copilot-instructions.md')),
      'copilot-instructions.md',
    ).toBe(true);
    expect(
      existsSync(join(wsDir, '.github/instructions/ui.instructions.md')),
      'ui.instructions.md copied from framework',
    ).toBe(true);
  });

  it('canvas copy contains packages/ but not node_modules/ or nested pnpm config', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-copy', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const canvasCopy = join(outDir, 'ws-copy/canvas');
    expect(existsSync(join(canvasCopy, 'packages')), 'packages/ present').toBe(true);
    expect(existsSync(join(canvasCopy, 'node_modules')), 'node_modules absent').toBe(false);
    expect(existsSync(join(canvasCopy, 'dist')), 'dist absent').toBe(false);
    // Build artefacts must be excluded at ANY depth — a nested packages/ui/dist
    // would shadow live source with stale types (the bug this guards against).
    expect(existsSync(join(canvasCopy, 'packages/ui/dist')), 'nested ui/dist absent').toBe(false);
    expect(existsSync(join(canvasCopy, 'packages/ui/node_modules')), 'nested node_modules absent').toBe(false);
    // nested pnpm config must not be copied (would be a redundant 2nd workspace root)
    expect(existsSync(join(canvasCopy, 'pnpm-lock.yaml')), 'nested lock absent').toBe(false);
    expect(existsSync(join(canvasCopy, 'pnpm-workspace.yaml')), 'nested workspace absent').toBe(false);
    // core source files preserved
    expect(existsSync(join(canvasCopy, 'packages/shell')), 'packages/shell present').toBe(true);
    expect(existsSync(join(canvasCopy, 'packages/ui')), 'packages/ui present').toBe(true);
  });

  it('all @riai/canvas-* packages are publishable (built dist + types, consistent)', () => {
    // For npm publishing (Option B) every package ships built dist + .d.ts and
    // points exports/main/module/types at it — consistently across all four.
    for (const pkg of ['shell', 'ui', 'shell-contracts', 'federation']) {
      const json = readJson(join(ROOT, `packages/${pkg}/package.json`));
      const exp = json.exports?.['.'];
      expect(exp?.types, `${pkg} ships built types`).toBe('./dist/index.d.ts');
      expect(exp?.import, `${pkg} ships ESM`).toBe('./dist/index.js');
      expect(exp?.require, `${pkg} ships CJS`).toBe('./dist/index.cjs');
      expect(json.files, `${pkg} publishes dist/`).toContain('dist');
    }
  });

  it('pnpm-workspace.yaml includes canvas/packages/* and packages/*', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-yaml', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const yaml = readFileSync(join(outDir, 'ws-yaml/pnpm-workspace.yaml'), 'utf8');
    expect(yaml).toContain("'canvas/packages/*'");
    expect(yaml).toContain("'canvas/packages/plugins/*'");
    expect(yaml).toContain("'packages/*'");
  });

  it("root vite.config.ts has @riai/canvas-* aliases pointing to ./canvas/", () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-aliases', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const vite = readFileSync(join(outDir, 'ws-aliases/vite.config.ts'), 'utf8');
    expect(vite).toContain("'@riai/canvas-contracts'");
    expect(vite).toContain("'@riai/canvas-ui'");
    expect(vite).toContain("'@riai/canvas-shell'");
    expect(vite).toContain('./canvas/');
    // must NOT use the old nested-package depth
    expect(vite).not.toContain('../../canvas/');
  });

  it('vite.config.ts enables manifest + disables preload for on-demand plugin chunks', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-chunks', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const vite = readFileSync(join(outDir, 'ws-chunks/vite.config.ts'), 'utf8');
    expect(vite).toContain('manifest: true');
    expect(vite).toContain('modulePreload: false');
    // the build plugin that records per-source byte buckets for the app drill-down
    expect(vite).toContain('bundleBuckets');
    expect(vite).toContain('module-buckets.json');
  });

  it("root package.json uses workspace:* refs for @riai/canvas-* deps", () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-refs', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const pkg = readJson(join(outDir, 'ws-refs/package.json'));
    expect(pkg.name).toBe('ws-refs');
    expect(pkg.dependencies['@riai/canvas-shell']).toBe('workspace:*');
    expect(pkg.dependencies['@riai/canvas-ui']).toBe('workspace:*');
    expect(pkg.dependencies['@riai/canvas-contracts']).toBe('workspace:*');
  });

  it('src/plugins/index.ts auto-discovers plugins via import.meta.glob', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-disc', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const plugins = readFileSync(join(outDir, 'ws-disc/src/plugins/index.ts'), 'utf8');
    expect(plugins).toContain('import.meta.glob');
    expect(plugins).toContain('../../packages/*/src/index.tsx');
    expect(plugins).toContain('registry.registerStatic');
    expect(plugins).toContain('export function registerPlugins');
    // plugin enablement: skip plugins disabled via env
    expect(plugins).toContain('VITE_CANVAS_DISABLED_PLUGINS');
  });

  it('generates src/vite-env.d.ts for import.meta.glob types', () => {
    const outDir = makeTempDir();
    runCli(CLI, ['new', 'workspace', 'ws-env', '--canvas-source', ROOT, '--outdir', outDir], ROOT);

    const envd = readFileSync(join(outDir, 'ws-env/src/vite-env.d.ts'), 'utf8');
    expect(envd).toContain('vite/client');
  });

  it('does not overwrite an existing workspace', () => {
    const outDir = makeTempDir();
    // First run succeeds
    runCli(CLI, ['new', 'workspace', 'ws-dupe', '--canvas-source', ROOT, '--outdir', outDir], ROOT);
    // Second run must fail
    const result = runCli(
      CLI,
      ['new', 'workspace', 'ws-dupe', '--canvas-source', ROOT, '--outdir', outDir],
      ROOT,
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toMatch(/already exists/i);
  });

  it('fails when not run from a canvas root', () => {
    const outDir   = makeTempDir();
    // Pass a temp dir as canvas-source — it has no packages/shell/ inside
    const fakeSrc  = makeTempDir();
    const result   = runCli(
      CLI,
      ['new', 'workspace', 'ws-bad', '--canvas-source', fakeSrc, '--outdir', outDir],
      ROOT,
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toMatch(/canvas framework root|packages\/shell/i);
  });
});

// ─── framework wiring (regression guards for what the scaffold relies on) ──────

describe('framework wiring', () => {
  it('registerRemote loads ESM remotes (Module Federation) via type: module', () => {
    // Vite-built remotes are ESM; the runtime must load them with type:'module'
    // or it throws "Cannot use import statement outside a module".
    const src = readFileSync(join(ROOT, 'packages/shell/src/services/PluginRegistry.ts'), 'utf8');
    expect(src).toContain('loadRemote');
    expect(src).toMatch(/type:\s*'module'/);
  });

  it('@riai/canvas-shell barrel exports CanvasProvider and DevPanel', () => {
    const barrel = readFileSync(join(ROOT, 'packages/shell/src/index.ts'), 'utf8');
    expect(barrel).toContain('CanvasProvider');
    // DevPanel lives in the components sub-barrel, re-exported via export * from './components'
    const components = readFileSync(join(ROOT, 'packages/shell/src/components/index.ts'), 'utf8');
    expect(components).toContain('DevPanel');
  });

  it('AppRoutes has a default 404 (catch-all) that is overridable', () => {
    const routes = readFileSync(join(ROOT, 'packages/shell/src/router/routes.tsx'), 'utf8');
    expect(routes).toContain('path="*"');           // catch-all route
    expect(routes).toContain('notFound');           // overridable prop
    // NotFound lives in the components sub-barrel, re-exported via export * from './components'
    const components = readFileSync(join(ROOT, 'packages/shell/src/components/index.ts'), 'utf8');
    expect(components).toContain('NotFound');       // exported for reuse/override
  });

  it('AppRoutes has a top-level error boundary + overridable error page', () => {
    const routes = readFileSync(join(ROOT, 'packages/shell/src/router/routes.tsx'), 'utf8');
    expect(routes).toContain('ErrorBoundary');
    expect(routes).toContain('errorPage');
    expect(existsSync(join(ROOT, 'packages/shell/src/components/ErrorBoundary/ErrorBoundary.tsx'))).toBe(true);
  });

  it('@riai/canvas-ui exports a toast service (ToastProvider + useToast)', () => {
    const ui = readFileSync(join(ROOT, 'packages/ui/src/index.ts'), 'utf8');
    expect(ui).toContain('ToastProvider');
    expect(ui).toContain('useToast');
  });

  it('@riai/canvas-contracts exports feature-flag hooks', () => {
    const contracts = readFileSync(join(ROOT, 'packages/shell-contracts/src/index.ts'), 'utf8');
    expect(contracts).toContain('useFeatureFlag');
    expect(contracts).toContain('FlagsContext');
  });

  it('kitchen-sink plugin demonstrates useToast + useFeatureFlag', () => {
    const ks = readFileSync(join(ROOT, 'packages/plugins/kitchen-sink-plugin/src/index.tsx'), 'utf8');
    expect(ks).toContain('useToast');
    expect(ks).toContain('useFeatureFlag');
    expect(ks).toContain("from '@riai/canvas-ui'");
    // also demonstrates GuestErrorBoundary via a crash button
    expect(ks).toContain('Crash this plugin');
  });

  it("shell's own dev app wires ToastProvider + FlagsContext (so plugin demos work)", () => {
    const main = readFileSync(join(ROOT, 'packages/shell/src/main.tsx'), 'utf8');
    expect(main).toContain('ToastProvider');
    expect(main).toContain('FlagsContext.Provider');
  });

  it('CanvasProvider wires toasts + flags, and supports a flags prop', () => {
    const src = readFileSync(join(ROOT, 'packages/shell/src/providers/CanvasProvider.tsx'), 'utf8');
    expect(src).toContain('ToastProvider');
    expect(src).toContain('FlagsContext.Provider');
    expect(src).toContain('flags?:');
    expect(src).toContain('VITE_CANVAS_FLAGS');
  });

  it('CanvasProvider supports init hooks + a default splash', () => {
    const src = readFileSync(join(ROOT, 'packages/shell/src/providers/CanvasProvider.tsx'), 'utf8');
    expect(src).toContain('init?:');
    expect(src).toContain('splash?:');
    expect(src).toContain('DefaultSplash');
    // init runs after auth is ready (gated on auth state)
    expect(src).toContain('useAuth');
  });

  it('@riai/canvas-shell is resolvable (has an exports map with built types)', () => {
    // Without this, TS/`tsc -b` in consumer apps cannot resolve '@riai/canvas-shell'.
    const pkg = readJson(join(ROOT, 'packages/shell/package.json'));
    expect(pkg.exports?.['.']?.types).toBe('./dist/index.d.ts');
  });

  it('ThemeProvider imports the design-token stylesheet', () => {
    // Consumer apps get tokens + reset automatically by rendering <ThemeProvider>.
    const theme = readFileSync(join(ROOT, 'packages/ui/src/theme/index.tsx'), 'utf8');
    expect(theme).toMatch(/import ['"]\.\.\/styles\/globals\.css['"]/);
  });

  it('ui styles/globals.css wires the design system layers', () => {
    const css = readFileSync(join(ROOT, 'packages/ui/src/styles/globals.css'), 'utf8');
    expect(css).toContain('@import "tailwindcss"'); // Tailwind v4 base
    expect(css).toContain('./base/semantic-light.css'); // semantic token layer
  });
});
