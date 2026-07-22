import type { pluginRegistry } from '@riai/canvas-shell';
import type { PluginConfig, PluginModule } from '@riai/canvas-contracts';
import landingPlugin from './landingPlugin';

type RemotePluginEnvEntry = {
  id: string;
  entryPoint: string;
  name?: string;
  version?: string;
  metadata?: Record<string, string>;
};

type PluginRegistry = typeof pluginRegistry;

/**
 * Auto-discovers every plugin under packages/.
 *
 * A plugin is a package with `src/index.tsx` (default export: PluginModule) and an
 * optional `plugin.config.json` (id, name, version, description, author). Drop one in
 * and it registers automatically — no edits here.
 *
 * Today that's `packages/legacy` (the whole old `web` app as one catch-all plugin). As
 * pages are extracted into standalone @riai/canvas-* plugins, they land in packages/ too and
 * register the same way — see spec/canvas-riai-separation-plan.md.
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
  //   VITE_CANVAS_DISABLED_PLUGINS="legacy-web,other-id"
  const disabledRaw = (import.meta.env.VITE_CANVAS_DISABLED_PLUGINS as string | undefined) ?? '';
  const disabled = new Set(
    disabledRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  // ── First-party plugins (not auto-discoverable via glob) ──────────────────
  // Landing page — registered before the legacy catch-all so its '/' route wins.
  if (!disabled.has(landingPlugin.id)) {
    registry.registerStatic(
      {
        id: landingPlugin.id,
        name: 'RIAI Landing Page',
        version: '1.0.0',
        metadata: { author: 'Reinvention AI', description: 'Full-screen SSO landing page' },
      },
      landingPlugin,
    );
  }

  // ── Auto-discovered plugins (packages/*/src/index.tsx) ────────────────────
  for (const [path, mod] of Object.entries(modules)) {
    const plugin = mod.default;
    if (!plugin?.id) continue;

    const dir = path.replace(/\/src\/index\.tsx$/, '');
    const cfg = configs[`${dir}/plugin.config.json`]?.default ?? {};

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

export function registerRemotePlugins(registry: PluginRegistry): void {
  const raw = (import.meta.env.VITE_CANVAS_PLUGINS as string | undefined) ?? '[]';
  let entries: RemotePluginEnvEntry[] = [];
  try {
    entries = JSON.parse(raw);
  } catch {
    console.warn('[Canvas] Failed to parse VITE_CANVAS_PLUGINS — check .env.local syntax');
    return;
  }

  for (const entry of entries) {
    if (!entry.id || !entry.entryPoint) continue;

    const config: PluginConfig = {
      id: entry.id,
      name: entry.name ?? entry.id,
      version: entry.version ?? '0.0.1',
      entryPoint: entry.entryPoint,
      metadata: { author: entry.metadata?.author ?? '', description: entry.metadata?.description ?? '' },
    };

    registry.registerRemote(config).catch((err) =>
      console.error(`[Canvas] Failed to load remote plugin "${entry.id}":`, err),
    );
  }
}
