import type { pluginRegistry } from '@riai/canvas-shell';
import type { PluginConfig, PluginModule } from '@riai/canvas-contracts';
import landingPlugin from './landingPlugin';

// VITE_CANVAS_PLUGINS — JSON array of PluginConfig objects with an entryPoint URL.
// Each entry is loaded at runtime via @module-federation/runtime (Phase 2 — registerRemote).
// Set in .env.local for dev, or via k8s ConfigMap for production.
// Example: [{"id":"talent-acquisition","entryPoint":"http://localhost:5173/remoteEntry.js","name":"Talent Acquisition","version":"0.0.0","metadata":{}}]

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

  // ── Remote plugins from VITE_CANVAS_PLUGINS (Phase 2 — Module Federation) ──
  // Loaded at runtime; routes appear once the fetch resolves and registry fires onChange.
  // Prefer window.__CANVAS_CONFIG__ (k8s ConfigMap runtime injection) over the build-time value.
  const pluginsEnv = (
    (window as unknown as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__?.VITE_CANVAS_PLUGINS ??
    (import.meta.env.VITE_CANVAS_PLUGINS as string | undefined)
  )?.trim();
  if (pluginsEnv) {
    try {
      const remoteConfigs = JSON.parse(pluginsEnv) as PluginConfig[];
      for (const config of remoteConfigs) {
        if (!disabled.has(config.id)) {
          void registry.registerRemote(config);
        }
      }
    } catch (err) {
      console.error('[PluginRegistry] Failed to parse VITE_CANVAS_PLUGINS:', err);
    }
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
