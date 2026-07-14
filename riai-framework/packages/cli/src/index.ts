#!/usr/bin/env tsx
/**
 * @riai/canvas-cli — Canvas developer CLI
 *
 * Commands:
 *   canvas new workspace <name>          Create a new Canvas consumer workspace (sibling to canvas/)
 *   canvas new plugin    <name>          Scaffold a plugin in the current workspace
 *   canvas new app       <name>          Scaffold a standalone Canvas app
 *   canvas list plugins                  List plugins in packages/plugins/
 *   canvas help                          Show usage
 */

import { mkdirSync, writeFileSync, cpSync, readdirSync, existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
// NOTE: @riai/canvas-create-app is imported lazily (only by newApp/newWorkspace) so
// `canvas new plugin` / `list plugins` work in a fresh workspace before
// `pnpm install` has linked it.

// ─── arg parsing ─────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const [cmd, sub, name] = argv;

function getFlag(flag: string): string | undefined {
  const i = argv.indexOf(flag);
  return i !== -1 ? argv[i + 1] : undefined;
}

// ─── dispatch ────────────────────────────────────────────────────────────────

void (async () => {
  if (cmd === 'new' && sub === 'workspace') {
    await newWorkspace(name);
  } else if (cmd === 'new' && sub === 'plugin') {
    newPlugin(name);
  } else if (cmd === 'new' && sub === 'app') {
    await newApp(name);
  } else if (cmd === 'list' && sub === 'plugins') {
    listPlugins();
  } else {
    printHelp();
  }
})();

// ─── canvas new workspace ────────────────────────────────────────────────────

/**
 * Creates a full consumer workspace ALONGSIDE the canvas/ framework. The app
 * itself lives at the workspace ROOT (flattened) — the root package.json is both
 * the app and the pnpm workspace root, so `pnpm dev` just works:
 *
 *   <name>/
 *     canvas/          ← copy of the canvas framework (the "installed" version)
 *     src/             ← your app: App.tsx, components/AppLayout.tsx, plugins/
 *     index.html
 *     vite.config.ts   ← aliases @riai/canvas-* → ./canvas/ source
 *     tsconfig.json
 *     package.json     ← the app AND the workspace root
 *     pnpm-workspace.yaml
 *     packages/        ← local plugins you build (created on demand)
 *
 * The pnpm workspace includes canvas/packages/* so @riai/canvas-* deps resolve via
 * the local copy without needing to publish to npm.
 *
 * When canvas is eventually published, the migration is:
 *   1. Delete canvas/ from the workspace
 *   2. Update pnpm-workspace.yaml to remove canvas entries
 *   3. Set @riai/canvas-* deps to real semver versions in package.json
 *   4. pnpm install
 */
async function newWorkspace(workspaceName: string | undefined) {
  if (!workspaceName) {
    console.error('\n  Usage: canvas new workspace <name>\n');
    process.exit(1);
  }

  const { buildAppFiles } = await import('@riai/canvas-create-app');

  // ── 0. Validate we're in the canvas framework root ──────────────────────────
  const canvasSource = getFlag('--canvas-source') ?? process.cwd();
  const isCanvasRoot =
    existsSync(join(canvasSource, 'packages/shell')) &&
    existsSync(join(canvasSource, 'packages/shell-contracts')) &&
    existsSync(join(canvasSource, 'pnpm-workspace.yaml'));

  if (!isCanvasRoot) {
    console.error([
      '',
      '  Error: canvas new workspace must be run from the canvas framework root.',
      `  Expected to find packages/shell/ and packages/shell-contracts/ in: ${canvasSource}`,
      '',
      '  Run this command from the canvas/ directory:',
      '    cd canvas/',
      `    tsx packages/cli/src/index.ts new workspace ${workspaceName}`,
      '',
    ].join('\n'));
    process.exit(1);
  }

  // ── 1. Determine output location ─────────────────────────────────────────────
  // Default: sibling of canvas/ (in the parent directory)
  const outputBase = getFlag('--outdir') ?? resolve(canvasSource, '..');
  const outputDir  = resolve(outputBase, workspaceName);

  if (existsSync(outputDir)) {
    console.error(`\n  Error: directory already exists: ${outputDir}\n`);
    process.exit(1);
  }

  const appTitle = workspaceName
    .split(/[-_]/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  console.log(`\n  Creating Canvas workspace: ${workspaceName}\n`);

  // ── 2. Copy canvas framework (excluding build artefacts + nested pnpm config) ─
  // The nested pnpm-lock.yaml / pnpm-workspace.yaml would be redundant (and a
  // second workspace root) inside the consumer workspace — drop them.
  const canvasDest = join(outputDir, 'canvas');
  const EXCLUDED_DIRS  = ['node_modules', 'dist', 'coverage', '.git'];
  const EXCLUDED_FILES = ['pnpm-lock.yaml', 'pnpm-workspace.yaml'];

  cpSync(canvasSource, canvasDest, {
    recursive: true,
    filter: (src: string) => {
      const rel = src.slice(canvasSource.length).replace(/\\/g, '/');
      const segments = rel.split('/').filter(Boolean);
      // Exclude these dirs (and their contents) at ANY depth — e.g. packages/ui/dist,
      // not just a top-level dist. Build artefacts must never travel into a workspace,
      // or stale types/JS shadow the live source.
      if (segments.some((s) => EXCLUDED_DIRS.includes(s))) return false;
      // Exclude these files by name at any depth (nested pnpm config, lockfiles).
      if (EXCLUDED_FILES.includes(segments[segments.length - 1])) return false;
      return true;
    },
  });
  console.log(`    + canvas/  (framework copy — ${[...EXCLUDED_DIRS, ...EXCLUDED_FILES].join(', ')} excluded)`);

  // ── 3. Scaffold the app at the workspace ROOT ─────────────────────────────────
  // Vite aliases so @riai/canvas-* resolves from the canvas/ copy at source level
  // (no pre-build step needed, HMR works across boundaries). __dirname is the
  // workspace root, so canvas/ is one level down: ./canvas/...
  const viteAliases = [
    `      '@riai/canvas-contracts': resolve(__dirname, './canvas/packages/shell-contracts/src/index.ts'),`,
    `      '@riai/canvas-ui':        resolve(__dirname, './canvas/packages/ui/src/index.ts'),`,
    `      '@riai/canvas-shell':     resolve(__dirname, './canvas/packages/shell/src/index.ts'),`,
  ].join('\n');

  const appFiles = buildAppFiles(workspaceName, 'workspace:*', viteAliases);

  // The app's package.json doubles as the workspace root — add a description.
  const appPkg = JSON.parse(appFiles['package.json']);
  appPkg.description = `${workspaceName} — built on Canvas`;
  appFiles['package.json'] = JSON.stringify(appPkg, null, 2);

  // The workspace gets its own richer README (overrides the app's basic one).
  appFiles['README.md'] = workspaceReadme(workspaceName, appTitle);

  // Auto-discover plugins from packages/ via Vite glob — no manual wiring.
  // (buildAppFiles already emits src/vite-env.d.ts for the import.meta.glob types.)
  appFiles['src/plugins/index.ts'] = autoDiscoverPlugins();

  // This (vendored) workspace consumes @riai/canvas-* from the copied source via Vite
  // aliases. Mirror that for tsc with tsconfig paths, so `tsc -b` resolves the same
  // source (the published packages' dist exports aren't present in the copy).
  const tsconfig = JSON.parse(appFiles['tsconfig.json']);
  tsconfig.compilerOptions.paths = {
    '@riai/canvas-contracts': ['./canvas/packages/shell-contracts/src/index.ts'],
    '@riai/canvas-ui': ['./canvas/packages/ui/src/index.ts'],
    '@riai/canvas-shell': ['./canvas/packages/shell/src/index.ts'],
  };
  appFiles['tsconfig.json'] = JSON.stringify(tsconfig, null, 2);

  mkdirSync(outputDir, { recursive: true });
  for (const [relPath, content] of Object.entries(appFiles)) {
    const fullPath = join(outputDir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
    console.log(`    + ${relPath}`);
  }

  // ── 3b. Copy the shell's public assets (fonts + default images) ──────────────
  // The built-in shell references /fonts/* and /images/* from the APP's public
  // dir (Inter/Graphik fonts, logo, hero + gradient backgrounds). Seed them so a
  // fresh app renders correctly; apps can replace/override these freely.
  const shellPublic = join(canvasDest, 'packages/shell/public');
  if (existsSync(shellPublic)) {
    cpSync(shellPublic, join(outputDir, 'public'), { recursive: true });
    console.log(`    + public/  (fonts + default shell images)`);
  }

  // ── 3c. Copy the canonical AI instruction files (single source of truth) ─────
  // The app's own AGENTS.md + .github/copilot-instructions.md are written by
  // buildAppFiles; here we copy the path-scoped UI rules from the framework so
  // they're not a second authored copy. See docs/ai-instructions.md.
  const canvasInstructions = join(canvasDest, '.github/instructions');
  if (existsSync(canvasInstructions)) {
    cpSync(canvasInstructions, join(outputDir, '.github/instructions'), { recursive: true });
    console.log(`    + .github/instructions/  (UI rules for AI assistants)`);
  }

  // ── 4. Write the pnpm workspace definition ────────────────────────────────────
  writeFileSync(
    join(outputDir, 'pnpm-workspace.yaml'),
    `packages:\n` +
    `  # Canvas framework — treat as local packages (like node_modules, but visible)\n` +
    `  - 'canvas/packages/*'\n` +
    `  - 'canvas/packages/plugins/*'\n` +
    `  # Local plugins you build\n` +
    `  - 'packages/*'\n`,
  );
  console.log(`    + pnpm-workspace.yaml`);

  console.log(`
  Done! Next steps:

    cd ${outputDir.replace(resolve(canvasSource, '..') + '/', '')}
    pnpm install
    pnpm dev

  To add a plugin (auto-discovered — no wiring needed):

    tsx canvas/packages/cli/src/index.ts new plugin my-feature --outdir packages
    pnpm install   # link the new workspace package, then it just appears

  When @riai/canvas-* packages are published to npm:
    1. Delete canvas/ from this workspace
    2. Remove canvas/packages/* from pnpm-workspace.yaml
    3. Set @riai/canvas-* to real semver versions (e.g. "^1.0.0")
    4. pnpm install
`);
}

/**
 * Generates src/plugins/index.ts for a workspace — auto-discovers every plugin
 * package under packages/ via Vite's import.meta.glob, so dropping a new plugin
 * into packages/ registers it with zero edits to app source.
 */
function autoDiscoverPlugins(): string {
  return `import type { pluginRegistry } from '@riai/canvas-shell';
import type { PluginConfig, PluginModule } from '@riai/canvas-contracts';

type PluginRegistry = typeof pluginRegistry;

/**
 * Auto-discovers every plugin under packages/.
 *
 * Drop a plugin package in packages/<name>-plugin/ with:
 *   - src/index.tsx       (default export: PluginModule)
 *   - plugin.config.json  (id, name, version, description, author)
 * and it is registered automatically — no edits to this file needed.
 *
 * Uses Vite's import.meta.glob (eager) so discovery happens at build time.
 * (Prefer this over hand-registering? Delete the glob and call
 *  registry.registerStatic(config, module) explicitly instead.)
 */
const modules = import.meta.glob('../../packages/*/src/index.tsx', { eager: true }) as Record<
  string,
  { default: PluginModule }
>;
const configs = import.meta.glob('../../packages/*/plugin.config.json', { eager: true }) as Record<
  string,
  { default: { id?: string; name?: string; version?: string; description?: string; author?: string } }
>;

export function registerPlugins(registry: PluginRegistry): void {
  // Disable plugins per environment without deleting them:
  //   VITE_CANVAS_DISABLED_PLUGINS="ump-brief,other-id"
  const disabledRaw = (import.meta.env.VITE_CANVAS_DISABLED_PLUGINS as string | undefined) ?? '';
  const disabled = new Set(
    disabledRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  for (const [path, mod] of Object.entries(modules)) {
    const plugin = mod.default;
    if (!plugin?.id) continue;

    const dir = path.replace(/\\/src\\/index\\.tsx$/, '');
    const cfg = configs[\`\${dir}/plugin.config.json\`]?.default ?? {};

    const config: PluginConfig = {
      id: cfg.id ?? plugin.id,
      name: cfg.name ?? plugin.id,
      version: cfg.version ?? '0.0.1',
      metadata: { author: cfg.author ?? '', description: cfg.description ?? '' },
    };

    if (disabled.has(config.id)) continue; // skipped via VITE_CANVAS_DISABLED_PLUGINS

    registry.registerStatic(config, plugin);
  }
}
`;
}

/** Workspace-level README (richer than the per-app README from create-app). */
function workspaceReadme(name: string, title: string): string {
  return `# ${title}

${name} — a product built on [Canvas](./canvas/README.md).

## Layout

\`\`\`
${name}/
  canvas/            Canvas framework (local copy — like node_modules, but visible)
  src/               Your app
    App.tsx          Wires ThemeProvider + CanvasProvider (branding) + AppRoutes
    plugins/
      index.ts       Auto-discovers plugins from packages/
  packages/          Local plugins you build (created on demand)
  vite.config.ts     Aliases @riai/canvas-* to ./canvas/ source (no build step, HMR works)
  pnpm-workspace.yaml
\`\`\`

## Develop

\`\`\`bash
pnpm install
pnpm dev          # starts the app on http://localhost:3000
\`\`\`

### Dev tools (DevPanel)

In dev you get a floating **⚡ panel** (bottom-right) showing the live plugin
registry, the dependency-layer law, bundle rules, and — after a production
build — chunk sizes. It is dev-only and stripped from production builds.

It's **on by default**. To turn it off, set in \`.env.local\`:

\`\`\`bash
VITE_CANVAS_DEVPANEL=false
\`\`\`

The toggle lives in \`src/App.tsx\` (\`showDevPanel\`) if you'd rather change it there.

## Add a plugin

Plugins are **auto-discovered**. A plugin is its own package under \`packages/\`;
\`src/plugins/index.ts\` globs \`packages/*\` and registers each one — you don't edit
app source to add a plugin.

1. Scaffold the plugin package:

   \`\`\`bash
   tsx canvas/packages/cli/src/index.ts new plugin my-feature --outdir packages
   \`\`\`

2. Link the new workspace package:

   \`\`\`bash
   pnpm install
   \`\`\`

That's it. The plugin's routes (declared in its \`routeManifest\`) are live, and any
route with a \`navLabel\` shows up in the default sidebar automatically.

> Prefer to register plugins by hand instead? Replace the glob in
> \`src/plugins/index.ts\` with explicit \`registry.registerStatic(config, module)\` calls.

## Chrome & branding

The app uses Canvas's **built-in (RIAI) shell** — header, collapsible
plugin-driven sidebar, and page layouts — out of the box.

- **Brand it** via the \`branding\` prop on \`<CanvasProvider>\` in \`src/App.tsx\`
  (app name, logo light/dark, Support link).
- **Per-route page style** with \`RouteDefinition.layout\`:
  \`'standard'\` | \`'centered'\` | \`'full-bleed'\`.
- **Override a page style** globally via
  \`componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'app')\`.
- **Replace the whole chrome**: write a component that renders \`<Outlet />\`
  and pass it — \`<AppRoutes layout={MyLayout} />\`.

## Migrating off the local Canvas copy

When \`@riai/canvas-*\` is published to npm:

1. Delete \`canvas/\`
2. Remove the \`canvas/packages/*\` lines from \`pnpm-workspace.yaml\`
3. Set \`@riai/canvas-*\` deps in \`package.json\` to real semver versions (e.g. \`^1.0.0\`)
4. \`pnpm install\`
`;
}

// ─── canvas new plugin ────────────────────────────────────────────────────────

function newPlugin(pluginName: string | undefined) {
  if (!pluginName) {
    console.error('\n  Usage: canvas new plugin <name> [--outdir <path>]\n');
    process.exit(1);
  }

  const isWorkspace = existsSync(resolve(process.cwd(), 'pnpm-workspace.yaml'));
  const canvasRef   = getFlag('--canvas-version') ?? (isWorkspace ? 'workspace:*' : '^0.0.1');

  const dirName    = pluginName.endsWith('-plugin') ? pluginName : `${pluginName}-plugin`;
  const pkgName    = `@riai/canvas-${pluginName}`;
  const targetDir  = resolve(process.cwd(), getFlag('--outdir') ?? '.', dirName);
  const pluginId   = pluginName.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  const displayName = pluginName
    .split(/[-_]/)
    .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  if (existsSync(targetDir)) {
    console.error(`\n  Error: directory already exists: ${targetDir}\n`);
    process.exit(1);
  }

  const files: Record<string, string> = {
    'package.json': JSON.stringify({
      name: pkgName,
      version: '0.0.1',
      private: true,
      type: 'module',
      main: 'src/index.tsx',
      scripts: { build: 'vite build', typecheck: 'tsc --noEmit' },
      dependencies: { '@riai/canvas-contracts': canvasRef },
      devDependencies: {
        '@riai/canvas-federation': canvasRef,
        '@module-federation/vite': '^1.16.4',
        '@types/react': '^18.3.12',
        '@vitejs/plugin-react': '^4.3.1',
        'react': '^18.3.1',
        'react-dom': '^18.3.1',
        'typescript': '^5.5.3',
        'vite': '^6.0.0',
      },
      peerDependencies: { 'react': '^18.3.1', 'react-dom': '^18.3.1' },
    }, null, 2),

    'plugin.config.json': JSON.stringify({
      id: pluginId,
      name: displayName,
      version: '0.0.1',
      description: `${displayName} Canvas plugin`,
      category: 'feature',
      author: '',
    }, null, 2),

    'vite.config.ts': `import { createPluginConfig } from '@riai/canvas-federation';\n\nexport default createPluginConfig('${pluginId}', './src/index.tsx');\n`,

    // Required entry for the Module Federation remote build (Phase 2): the plugin is
    // built as a small app that also emits remoteEntry.js. Harmless in Phase 1.
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${displayName} — Canvas plugin remote</title>
  </head>
  <body>
    <script type="module" src="/src/index.tsx"></script>
  </body>
</html>
`,

    'tsconfig.json': JSON.stringify({
      compilerOptions: {
        target: 'ES2020', lib: ['ES2020', 'DOM', 'DOM.Iterable'],
        module: 'ESNext', skipLibCheck: true, moduleResolution: 'bundler',
        allowImportingTsExtensions: true, isolatedModules: true,
        moduleDetection: 'force', noEmit: true, jsx: 'react-jsx', strict: true,
      },
      include: ['src'],
    }, null, 2),

    'src/index.tsx': `import type { PluginModule } from '@riai/canvas-contracts';
import { lazy } from 'react';

// Page is lazy-loaded → this plugin ships as its own chunk ("plugin-${pluginId}")
// that only downloads when a user navigates to its route. The size shows in the
// Canvas DevPanel (Bundle tab + Plugins tab).
//
// Want a component up-front instead? Import it directly (no lazy). componentOverrides
// are global and applied at boot, so always import those statically — see below.
const ${displayName.replace(/ /g, '')}Page = lazy(() =>
  import('./pages/${displayName.replace(/ /g, '')}Page').then((m) => ({ default: m.${displayName.replace(/ /g, '')}Page })),
);

const plugin: PluginModule = {
  id: '${pluginId}',
  routeManifest: {
    guestId: '${pluginId}',
    basePath: '/${pluginId}',
    routes: [
      {
        path: '/${pluginId}',
        component: ${displayName.replace(/ /g, '')}Page,
        navLabel: '${displayName}', // shown in the shell sidebar; omit to hide from nav
        // navIcon: '🧩',
        // requiredGroups: ['canvas:admin'],
        // bypassLayout: true,
      },
    ],
  },

  // These are registered at boot (the plugin's manifest is loaded eagerly), so they
  // apply globally even before anyone visits this plugin's page. Keep their imports
  // static (not lazy) so the override/token code is present up-front:
  //   componentOverrides: { HelloWorld: MyHelloWorld },
  //   themeTokens: { '--riai-primary': '#8B5CF6' },
};

export default plugin;
`,

    [`src/pages/${displayName.replace(/ /g, '')}Page.tsx`]: `export function ${displayName.replace(/ /g, '')}Page() {
  return (
    <div style={{ padding: 24 }}>
      <h1>${displayName}</h1>
      <p>Plugin is working. Edit this file to build your feature.</p>
    </div>
  );
}
`,

    'README.md': `# ${displayName} Plugin\n\nScaffolded with \`canvas new plugin ${pluginName}\`.\n`,
  };

  console.log(`\n  Scaffolding Canvas plugin: ${pluginId}\n`);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(targetDir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
    console.log(`    + ${relPath}`);
  }

  console.log(`
  Done! If your app auto-discovers plugins (the workspace default), just link it:

       pnpm install   # then the plugin appears automatically

  If your app registers plugins by hand instead, add the dependency and register it:

       # app's package.json "dependencies":
       "${pkgName}": "workspace:*"     (then pnpm install)

       # app's src/plugins/index.ts:
       import ${displayName.replace(/ /g, '')}Plugin from '${pkgName}';
       registry.registerStatic(
         { id: '${pluginId}', name: '${displayName}', version: '0.0.1',
           metadata: { author: '', description: '' } },
         ${displayName.replace(/ /g, '')}Plugin,
       );
`);
}

// ─── canvas new app ───────────────────────────────────────────────────────────

async function newApp(appName: string | undefined) {
  if (!appName) {
    console.error('\n  Usage: canvas new app <name> [--outdir <path>] [--canvas-version <version>]\n');
    process.exit(1);
  }
  const { scaffoldApp } = await import('@riai/canvas-create-app');
  const outDir    = resolve(process.cwd(), getFlag('--outdir') ?? '.');
  const canvasRef = getFlag('--canvas-version')
    ?? (existsSync(resolve(process.cwd(), 'pnpm-workspace.yaml')) ? 'workspace:*' : '^0.0.1');

  console.log(`\n  Scaffolding Canvas app: ${appName}\n`);
  scaffoldApp(appName, outDir, canvasRef);
  console.log(`\n  Done!\n    cd ${appName}\n    pnpm install\n    pnpm dev\n`);
}

// ─── canvas list plugins ──────────────────────────────────────────────────────

function listPlugins() {
  const pluginsDir = resolve(process.cwd(), 'packages/plugins');
  if (!existsSync(pluginsDir)) {
    console.log('\n  No packages/plugins/ directory found in current workspace.\n');
    return;
  }

  const plugins: Array<{ id: string; name: string; version: string; dir: string }> = [];
  for (const entry of readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'node_modules') continue;
    const configPath = join(pluginsDir, entry.name, 'plugin.config.json');
    if (!existsSync(configPath)) continue;
    try {
      const cfg = JSON.parse(readFileSync(configPath, 'utf-8'));
      plugins.push({ id: cfg.id, name: cfg.name, version: cfg.version, dir: entry.name });
    } catch { /* skip */ }
  }

  if (plugins.length === 0) {
    console.log('\n  No plugins found in packages/plugins/\n');
    return;
  }

  console.log(`\n  Canvas plugins (${plugins.length})\n`);
  for (const p of plugins) {
    console.log(`    ${p.id.padEnd(30)} ${p.name}  v${p.version}  (packages/plugins/${p.dir})`);
  }
  console.log('');
}

// ─── help ─────────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
  canvas — Canvas developer CLI

  Commands:

    canvas new workspace <name>
      Create a new consumer workspace alongside canvas/.
      Copies the framework, scaffolds an app, wires up a pnpm workspace.
      Run from the canvas/ root — creates ../<name>/ as a sibling.

    canvas new plugin <name> [--outdir <path>] [--canvas-version <version>]
      Scaffold a new Canvas plugin.
      --canvas-version  Pin @riai/canvas-* to a specific version (e.g. 0.0.1-alpha-billy.1).

    canvas new app <name> [--outdir <path>] [--canvas-version <version>]
      Scaffold a standalone Canvas shell app (no workspace copy).
      --canvas-version  Pin @riai/canvas-* to a specific version (e.g. 0.0.1-alpha-billy.1).
                        Default: workspace:* if in a workspace, otherwise ^0.0.1.

    canvas list plugins
      List plugins registered in packages/plugins/.

    canvas help
      Show this help.

  Examples:

    canvas new workspace ump
    canvas new plugin ump-brief
    canvas new app my-dashboard --outdir apps/
    canvas list plugins
`);
}
