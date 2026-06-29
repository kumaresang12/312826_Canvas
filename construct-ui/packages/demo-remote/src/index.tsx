import type { PluginModule } from '@riai/canvas-contracts';

/**
 * Minimal fixture demonstrating the S5 federation sidebar flow.
 *
 * This plugin has no routes — it surfaces in the shell's "Connected Apps" sidebar
 * section purely via plugin.config.json's `appearInSidebar: true` + `sidebarHref`.
 *
 * For a real Phase 2 MF remote: replace sidebarHref with the remote's entryPoint URL
 * and optionally add a routeManifest if the remote registers canvas routes.
 */
const demoRemotePlugin: PluginModule = {
  id: 'demo-remote',
};

export default demoRemotePlugin;
