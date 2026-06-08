#!/usr/bin/env tsx
/**
 * @canvas/create-app
 *
 * Scaffold a new Canvas shell application.
 * Exports buildAppFiles() + scaffoldApp() for programmatic use by @canvas/cli.
 */

import { mkdirSync, writeFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

// ─── core: build the file map ─────────────────────────────────────────────────

/**
 * Returns the full file-content map for a Canvas shell app.
 *
 * @param appName      Directory / package name (e.g. "ump-app")
 * @param canvasRef    Version ref for @canvas/* deps. Use 'workspace:*' inside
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
    if (id.includes('/canvas/packages/') || id.includes('node_modules/@canvas/')) return 'canvas (framework)';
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
      },
      dependencies: {
        '@canvas/contracts': canvasRef,
        '@canvas/shell': canvasRef,
        '@canvas/ui': canvasRef,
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
      },
    }, null, 2),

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
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@canvas/shell';
import { ThemeProvider } from '@canvas/ui';
import { AppLayout } from './components/AppLayout';
import { registerPlugins } from './plugins';

registerPlugins(pluginRegistry);

// DevPanel — floating ⚡ overlay: plugin registry, dependency layers, bundle rules,
// and (after a production build) chunk sizes. Dev-only — Vite strips it from prod.
// ON by default in dev. To turn it OFF, set VITE_CANVAS_DEVPANEL=false in .env.local.
const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

export function App() {
  return (
    <ThemeProvider>
      {/* Need to run setup before the app loads (prefs, feature flags, tenant data)
          or a custom loading screen? CanvasProvider runs init after auth, with the
          user, behind one splash:
            <CanvasProvider
              splash={<MySplash />}
              init={async ({ user }) => { await loadPreferences(user?.id); }}
            > */}
      <CanvasProvider>
        <BrowserRouter>
          {/* The layout is optional — drop the prop to use Canvas's built-in
              sidebar + header instead of your own AppLayout. */}
          <AppRoutes layout={AppLayout} />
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

    'src/components/AppLayout.tsx': `import { NavLink, Outlet } from 'react-router-dom';
import { usePlugins } from '@canvas/contracts';
import type { CSSProperties } from 'react';

/**
 * ${appTitle} chrome — rendered around every plugin page.
 * Edit freely. The only requirement: render <Outlet /> where plugin pages appear.
 *
 * The sidebar is data-driven: usePlugins() returns every registered plugin, so
 * any plugin you add to packages/ shows up here automatically (using each route's
 * navLabel, falling back to the plugin name).
 */
export function AppLayout() {
  const plugins = usePlugins();

  const links = plugins.flatMap((p) =>
    (p.module?.routeManifest?.routes ?? [])
      .filter((r) => !r.bypassLayout)
      .map((r) => ({ to: r.path, label: r.navLabel ?? p.config.name })),
  );

  const linkStyle = ({ isActive }: { isActive: boolean }): CSSProperties => ({
    display: 'block',
    padding: '10px 16px',
    color: isActive ? '#ffffff' : '#cbd5e1',
    background: isActive ? '#1e293b' : 'transparent',
    borderLeft: isActive ? '3px solid #6366f1' : '3px solid transparent',
    textDecoration: 'none',
    fontSize: 14,
    fontWeight: isActive ? 600 : 500,
  });

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <nav style={{ width: 240, background: '#0f172a', color: '#f9fafb', padding: '20px 0', flexShrink: 0 }}>
        <div style={{ padding: '0 16px 20px', fontWeight: 700, fontSize: 18 }}>
          ${appTitle}
        </div>

        <NavLink to="/" end style={linkStyle}>
          Home
        </NavLink>

        <div style={{ padding: '20px 16px 8px', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: '#64748b' }}>
          Plugins ({links.length})
        </div>

        {links.map((link) => (
          <NavLink key={link.to} to={link.to} style={linkStyle}>
            {link.label}
          </NavLink>
        ))}
      </nav>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <header style={{ height: 56, borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', padding: '0 24px', fontWeight: 600 }}>
          ${appTitle}
        </header>
        <main style={{ flex: 1, overflow: 'auto', padding: 24, background: '#f8fafc' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
`,

    'src/plugins/index.ts': `import type { pluginRegistry } from '@canvas/shell';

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

A Canvas shell application.

## Getting started

\`\`\`bash
pnpm install
pnpm dev
\`\`\`

## Adding plugins

\`\`\`bash
tsx canvas/packages/cli/src/index.ts new plugin my-feature
\`\`\`

Register the plugin in \`src/plugins/index.ts\`.

## Chrome

Edit \`src/components/AppLayout.tsx\` — your sidebar, header, nav.
Must render \`<Outlet />\` where plugin pages appear.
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
