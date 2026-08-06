import type { pluginRegistry } from '@riai/canvas-shell';
import type { PluginConfig, PluginModule } from '@riai/canvas-contracts';
import landingPlugin from './landingPlugin';
import { shouldDeferPluginToLegacy } from './legacyChromeRollback';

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
  {
    default: {
      id?: string;
      name?: string;
      version?: string;
      description?: string;
      author?: string;
      /** 'dev' = only register in development (import.meta.env.DEV). Omit for all envs. */
      env?: 'dev';
      // Federation sidebar fields (§6 of sidebar-shell-migration spec)
      appearInSidebar?: boolean;
      sidebarLabel?: string;
      sidebarIcon?: string;
      sidebarHref?: string;
    };
  }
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
      ...(cfg.appearInSidebar !== undefined && { appearInSidebar: cfg.appearInSidebar }),
      ...(cfg.sidebarLabel && { sidebarLabel: cfg.sidebarLabel }),
      ...(cfg.sidebarIcon && { sidebarIcon: cfg.sidebarIcon }),
      ...(cfg.sidebarHref && { sidebarHref: cfg.sidebarHref }),
    };

    if (disabled.has(config.id)) continue; // skipped via VITE_CANVAS_DISABLED_PLUGINS
    if (cfg.env === 'dev' && !import.meta.env.DEV) continue; // dev-only fixture
    // VITE_NEW_SIDEBAR=false: let legacy-web own /playground + dashboards (incl. tabs).
    if (shouldDeferPluginToLegacy(config.id)) continue;

    registry.registerStatic(config, plugin);
  }
}
