#!/usr/bin/env tsx
/**
 * @riai/canvas-create-app
 *
 * Scaffold a new Canvas shell application.
 * Exports buildAppFiles() + scaffoldApp() for programmatic use by @riai/canvas-cli.
 */

import { mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

// ─── core: build the file map ─────────────────────────────────────────────────

/**
 * Returns the full file-content map for a Canvas shell app.
 *
 * @param appName      Directory / package name (e.g. "ump-app")
 * @param canvasRef    Version ref for @riai/canvas-* deps. Use 'workspace:*' inside
 *                     a pnpm workspace, or a semver range when packages are published.
 * @param viteAliases  Optional indented lines to inject into vite resolve.alias.
 *                     Provide when canvas packages must be resolved from source
 *                     (e.g. workspace where canvas/ lives alongside packages/).
 */
export function buildAppFiles(
  appName: string,
  canvasRef: string,
  viteAliases?: string,
): Record<string, string> {
  const appTitle = appName
    .split(/[-_]/)
    .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  // Consumer-facing docs — the single source lives in ../templates/docs and is
  // copied into every app's docs/ with placeholders substituted. See
  // templates/README.md.
  const docFiles: Record<string, string> = {};
  const docsTemplateDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '../templates/docs');
  if (existsSync(docsTemplateDir)) {
    for (const f of readdirSync(docsTemplateDir)) {
      if (!f.endsWith('.md')) continue;
      docFiles[`docs/${f}`] = readFileSync(join(docsTemplateDir, f), 'utf8')
        .replace(/\{\{APP_TITLE\}\}/g, appTitle)
        .replace(/\{\{APP_NAME\}\}/g, appName);
    }
  }

  // Plugin code-splitting (lazy pages):
  //   - A plugin's manifest (index.tsx — routes, navLabel, componentOverrides,
  //     themeTokens) is loaded eagerly at boot, so global overrides apply
  //     immediately. Its page components are React.lazy → Vite code-splits them
  //     into their own async chunks automatically.
  //   - manifest: emits dist/.vite/manifest.json so the bundle-stats script can
  //     name each plugin's chunk "plugin-<id>" and the DevPanel can show its size.
  //   - modulePreload: false → lazy plugin pages download only when navigated to
  //     (role-gated plugins are never fetched by users who can't reach them).
  const buildBlock = `  build: {
    manifest: true,
    modulePreload: false,
  },`;

  // Dev tool: a build plugin that records how many bytes of each chunk come from
  // the framework vs React vs your own code, so the DevPanel can break down the
  // "app" chunk. Writes dist/.vite/module-buckets.json (read by bundle-stats.mjs).
  const bucketsPlugin = `function bundleBuckets() {
  function classify(id) {
    if (id.includes('/canvas/packages/') || id.includes('node_modules/@riai/canvas-')) return 'canvas (framework)';
    if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('react/jsx-runtime') || id.includes('node_modules/scheduler')) return 'react';
    if (id.includes('-plugin/')) return 'plugins';
    if (id.includes('node_modules')) return 'vendor';
    return 'your app';
  }
  return {
    name: 'canvas-bundle-buckets',
    generateBundle(_options, bundle) {
      const out = {};
      for (const [file, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'chunk') continue;
        const acc = {};
        for (const [id, mod] of Object.entries(chunk.modules)) {
          const len = mod.renderedLength || 0;
          if (!len) continue;
          const key = classify(id);
          acc[key] = (acc[key] || 0) + len;
        }
        out[file] = acc;
      }
      this.emitFile({ type: 'asset', fileName: '.vite/module-buckets.json', source: JSON.stringify(out) });
    },
  };
}`;

  const viteConfig = viteAliases
    ? `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

${bucketsPlugin}

export default defineConfig({
  plugins: [react(), bundleBuckets()],
  resolve: {
    alias: {
${viteAliases}
    },
  },
${buildBlock}
});
`
    : `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

${bucketsPlugin}

export default defineConfig({
  plugins: [react(), bundleBuckets()],
${buildBlock}
});
`;

  return {
    // Consumer docs (architecture, building-a-plugin, customising-the-shell)
    ...docFiles,

    'package.json': JSON.stringify({
      name: appName,
      version: '0.0.1',
      private: true,
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'tsc -b && vite build',
        postbuild: 'node scripts/bundle-stats.mjs',
        preview: 'vite preview',
        typecheck: 'tsc --noEmit',
        // Canvas CLI via one stable entry point, so docs say `pnpm canvas …`
        // regardless of vendored-vs-published. Vendored (canvas/ copy) for now;
        // when @riai/canvas-* is published, change this to the published bin (`canvas`).
        canvas: 'tsx canvas/packages/cli/src/index.ts',
      },
      dependencies: {
        '@riai/canvas-contracts': canvasRef,
        '@riai/canvas-shell': canvasRef,
        '@riai/canvas-ui': canvasRef,
        'react': '^18.3.1',
        'react-dom': '^18.3.1',
        'react-router-dom': '^6.28.0',
      },
      devDependencies: {
        '@types/react': '^18.3.12',
        '@types/react-dom': '^18.3.1',
        '@vitejs/plugin-react': '^4.3.1',
        'typescript': '^5.5.3',
        'vite': '^6.0.0',
        // Runs the vendored Canvas CLI via the `canvas` script. Drop once
        // @riai/canvas-* is published and the script points at the published bin.
        'tsx': '^4.19.0',
      },
      // pnpm v10 blocks dependency build scripts by default. Vite needs esbuild's,
      // so allow it here — otherwise `pnpm dev` can fail on a fresh install.
      pnpm: {
        onlyBuiltDependencies: ['esbuild'],
      },
    }, null, 2),

    // pnpm config for the generated workspace (mirrors the framework's .npmrc).
    '.npmrc': 'shamefully-hoist=false\nstrict-peer-dependencies=false\n',

    'vite.config.ts': viteConfig,

    'tsconfig.json': JSON.stringify({
      compilerOptions: {
        target: 'ES2020',
        useDefineForClassFields: true,
        lib: ['ES2020', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        skipLibCheck: true,
        moduleResolution: 'bundler',
        allowImportingTsExtensions: true,
        isolatedModules: true,
        moduleDetection: 'force',
        noEmit: true,
        jsx: 'react-jsx',
        strict: true,
      },
      include: ['src'],
    }, null, 2),

    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${appTitle}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,

    'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,

    'src/App.tsx': `import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';

registerPlugins(pluginRegistry);

// DevPanel — floating ⚡ overlay: plugin registry, dependency layers, bundle rules,
// and (after a production build) chunk sizes. Dev-only — Vite strips it from prod.
// ON by default in dev. To turn it OFF, set VITE_CANVAS_DEVPANEL=false in .env.local.
const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

export function App() {
  return (
    <ThemeProvider initialTenant="default" initialMode="light">
      {/* Brand the built-in shell for your app. Everything is optional — omitted
          fields fall back to the Canvas (RIAI) defaults.
            branding={{
              appName: '${appTitle}',
              logo: { lightSrc: '/logo.svg', darkSrc: '/logo-dark.svg' },
              support: { href: '/support' },   // or null to hide the Support link
            }}
          CanvasProvider also runs optional init() after auth and shows a splash:
            <CanvasProvider init={async ({ user }) => { await loadPreferences(user?.id); }}> */}
      <CanvasProvider branding={{ appName: '${appTitle}' }}>
        <BrowserRouter>
          {/* Built-in Canvas shell: header + collapsible sidebar (plugin-driven) +
              page layouts. To use your OWN chrome instead, write a component that
              renders <Outlet /> and pass it: <AppRoutes layout={MyLayout} />. */}
          <AppRoutes />
          {showDevPanel && <DevPanel />}
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
`,

    'src/vite-env.d.ts': `/// <reference types="vite/client" />\n`,

    'scripts/bundle-stats.mjs': `/**
 * bundle-stats.mjs — writes public/bundle-stats.json (+ dist/) that the Canvas
 * DevPanel's Bundle tab reads. Runs automatically after \`pnpm build\` via the
 * "postbuild" script. Pure Node, no dependencies.
 */
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { gzipSync } from 'zlib';
import { fileURLToPath } from 'url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const distDir = join(root, 'dist');
const assetsDir = join(distDir, 'assets');

if (!existsSync(assetsDir)) {
  console.error('[bundle-stats] dist/assets not found — run the build first');
  process.exit(0); // never fail the build
}

// Map output filename -> "plugin-<id>" using the Vite manifest, so each plugin's
// lazy chunk is labelled by which plugin it belongs to (matches the DevPanel).
const fileToPlugin = new Map();
const manifestPath = join(distDir, '.vite', 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const [src, entry] of Object.entries(manifest)) {
    const marker = 'packages/';
    const at = src.indexOf(marker);
    if (at === -1 || !entry.file) continue;
    const dir = src.slice(at + marker.length).split('/')[0];
    if (dir.endsWith('-plugin')) {
      fileToPlugin.set(entry.file.replace('assets/', ''), 'plugin-' + dir.slice(0, -'-plugin'.length));
    }
  }
}

function baseName(file) {
  const noExt = file.endsWith('.css') ? file.slice(0, -4) : file.slice(0, -3);
  // strip a trailing Vite content hash: -<8 chars from the base64url alphabet>
  // (the hash itself may contain '-' or '_', e.g. "Ddm-kKJ5")
  return noExt.replace(/-[A-Za-z0-9_-]{8}$/, '');
}

function classify(file) {
  if (fileToPlugin.has(file)) return fileToPlugin.get(file);
  if (file.endsWith('.css')) return 'styles';
  const base = baseName(file);
  if (base.endsWith('Adapter')) return 'auth-adapters';
  if (base === 'index') return 'app';
  return base; // a code-split chunk keeps its own readable name
}

const chunks = new Map();
for (const file of readdirSync(assetsDir)) {
  if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
  const full = join(assetsDir, file);
  const raw = statSync(full).size;
  const gz = gzipSync(readFileSync(full)).length;
  const name = classify(file);
  if (!chunks.has(name)) chunks.set(name, { name, files: [], sizeBytes: 0, gzipBytes: 0 });
  const c = chunks.get(name);
  c.files.push(file);
  c.sizeBytes += raw;
  c.gzipBytes += gz;
}

// Break each chunk down by source (canvas vs react vs your code) using the
// per-module byte buckets emitted by the bundleBuckets() build plugin. Final
// gz/raw is split proportionally to each bucket's rendered bytes.
const bucketsPath = join(distDir, '.vite', 'module-buckets.json');
const fileBuckets = existsSync(bucketsPath) ? JSON.parse(readFileSync(bucketsPath, 'utf8')) : {};
for (const c of chunks.values()) {
  const agg = {};
  for (const f of c.files) {
    const b = fileBuckets['assets/' + f] || fileBuckets[f] || {};
    for (const [k, v] of Object.entries(b)) agg[k] = (agg[k] || 0) + v;
  }
  const total = Object.values(agg).reduce((a, b) => a + b, 0);
  const keys = Object.keys(agg);
  if (total > 0 && keys.length > 1) {
    c.subChunks = keys
      .map((k) => ({
        name: k,
        sizeBytes: Math.round((c.sizeBytes * agg[k]) / total),
        gzipBytes: Math.round((c.gzipBytes * agg[k]) / total),
      }))
      .sort((a, b) => b.gzipBytes - a.gzipBytes);
  }
}

const stats = {
  generatedAt: new Date().toISOString(),
  chunks: [...chunks.values()].sort((a, b) => b.gzipBytes - a.gzipBytes),
};

const out = JSON.stringify(stats, null, 2);
mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public', 'bundle-stats.json'), out);
if (existsSync(join(root, 'dist'))) writeFileSync(join(root, 'dist', 'bundle-stats.json'), out);
console.log('[bundle-stats] wrote bundle-stats.json (' + stats.chunks.length + ' chunks)');
`,

    'src/plugins/index.ts': `import type { pluginRegistry } from '@riai/canvas-shell';

type PluginRegistry = typeof pluginRegistry;

/**
 * Register your Canvas plugins here.
 *
 * Phase 1 (static):
 *   import myPlugin from '@my-scope/my-plugin';
 *   registry.registerStatic({ id: '...', ... }, myPlugin);
 *
 * Phase 2 (remote MF, loaded at runtime from CDN):
 *   registry.registerRemote(config, 'https://cdn.example.com/plugin/remoteEntry.js');
 */
export function registerPlugins(_registry: PluginRegistry): void {
  // Add plugins here
}
`,

    'README.md': `# ${appTitle}

A Canvas shell application. **Full docs in [\`docs/\`](./docs/README.md)** —
architecture, building a plugin, and customising the shell.

## Getting started

\`\`\`bash
pnpm install
pnpm dev
\`\`\`

## Adding plugins

\`\`\`bash
pnpm canvas new plugin my-feature --outdir packages
pnpm install
\`\`\`

Plugins under \`packages/\` are auto-discovered — no edits to \`src/\`. See
[\`docs/building-a-plugin.md\`](./docs/building-a-plugin.md).

## Chrome

This app uses the built-in Canvas (RIAI) shell — header, collapsible
plugin-driven sidebar, and page layouts — out of the box.

- **Brand it** via the \`branding\` prop on \`<CanvasProvider>\` in \`src/App.tsx\`
  (app name, logo light/dark, Support link).
- **Pick a page style** per route with \`RouteDefinition.layout\`:
  \`'standard'\` (white card) | \`'centered'\` | \`'full-bleed'\`.
- **Override a page style** globally:
  \`componentOverrideRegistry.register('StandardPageLayout', MyPanel, '${appName}')\`.
- **Replace the whole chrome**: write a component that renders \`<Outlet />\`
  and pass it — \`<AppRoutes layout={MyLayout} />\`.
`,

    // ── AI assistant guardrails (Copilot/Claude/Cursor) ─────────────────────────
    // Seeded so a module team gets the rules the moment they scaffold. The full
    // framework rules live in canvas/AGENTS.md; UI rules in .github/instructions/.
    'AGENTS.md': `# AGENTS.md — ${appTitle} (built on Canvas)

**AI assistants: read this, then \`canvas/AGENTS.md\` for the full framework rules.**

- This is a **Canvas app**. Build features as **plugins** under \`packages/\`
  (\`tsx canvas/packages/cli/src/index.ts new plugin <name> --outdir packages\`) — they're
  auto-discovered. Don't edit \`canvas/\` (the installed framework) or \`src/App.tsx\` plumbing.
- Use the **built-in shell**; brand it via \`CanvasProvider\`'s \`branding\` prop in
  \`src/App.tsx\`. **Don't hand-roll a header/sidebar.**
- **UI rules:** \`.github/instructions/ui.instructions.md\` — keep components small
  (≲ 200 lines; split into components + hooks), reuse \`@riai/canvas-ui\` components + icons,
  style with design tokens (\`var(--color-*)\`), no Tailwind/MUI, no hardcoded colours.
- **Dependency Law / BFF auth / plugin contract:** \`canvas/AGENTS.md\` (source of truth).
  Plugins import only \`@riai/canvas-ui\` + \`@riai/canvas-contracts\` — never \`@riai/canvas-shell\`
  internals or another plugin; no \`localStorage\` token handling.

> These were seeded from Canvas at scaffold time. The canonical versions live in
> \`canvas/.github/\`; re-copy to refresh. See \`canvas/docs/ai-instructions.md\`.
`,

    '.github/copilot-instructions.md': `# GitHub Copilot — ${appTitle}

Read \`AGENTS.md\` and \`canvas/AGENTS.md\` before writing code. Always-on rules:

- Build features as **Canvas plugins** under \`packages/\`; never edit \`canvas/\`.
- Use the **built-in shell + branding**; reuse \`@riai/canvas-ui\` components + icons.
- **Design tokens only** — \`var(--color-*)\` / \`--spacing-*\` / \`--size-*\`; no Tailwind,
  MUI, styled-components, or hardcoded colours.
- **Keep components small** (≲ 200 lines) — split into components + hooks. No god components.
- Plugins import only \`@riai/canvas-ui\` + \`@riai/canvas-contracts\`, never \`@riai/canvas-shell\`
  internals or another plugin. No \`localStorage\`/\`sessionStorage\` token handling (BFF auth).

UI rules (auto-applied to \`*.tsx\`/\`*.css\`): \`.github/instructions/ui.instructions.md\`.
`,
  };
}

// ─── scaffoldApp ──────────────────────────────────────────────────────────────

export function scaffoldApp(
  appName: string,
  outDir: string,
  canvasRef: string,
  viteAliases?: string,
): void {
  const targetDir = resolve(outDir, appName);
  if (existsSync(targetDir)) {
    console.error(`\n  Error: directory already exists: ${targetDir}\n`);
    process.exit(1);
  }
  const files = buildAppFiles(appName, canvasRef, viteAliases);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(targetDir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
    console.log(`    + ${relPath}`);
  }
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────

const scriptPath = process.argv[1] ?? '';
const isMain = scriptPath.endsWith('create-app/src/index.ts')
  || scriptPath === fileURLToPath(import.meta.url);

if (isMain) {
  const args = process.argv.slice(2);
  function getFlag(flag: string): string | undefined {
    const i = args.indexOf(flag);
    return i !== -1 ? args[i + 1] : undefined;
  }

  const appName = args.find((a: string) => !a.startsWith('--'));
  const outDir  = resolve(process.cwd(), getFlag('--outdir') ?? '.');

  if (!appName) {
    console.error('\n  Usage: create-canvas-app <app-name> [--outdir <path>]\n');
    process.exit(1);
  }

  const canvasRef = existsSync(resolve(process.cwd(), 'pnpm-workspace.yaml'))
    ? 'workspace:*'
    : '^0.0.1';

  console.log(`\n  Scaffolding Canvas app: ${appName}\n`);
  scaffoldApp(appName, outDir, canvasRef);
  console.log(`\n  Done!\n    cd ${appName}\n    pnpm install\n    pnpm dev\n`);
}
