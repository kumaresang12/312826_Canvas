import { isLegacySidebarEnabled } from '../../packages/legacy/src/isLegacySidebarEnabled';

/**
 * Shell plugins that own AppLayout chrome (tab bar / contentChrome: tabular).
 * When VITE_NEW_SIDEBAR=false they must not register — otherwise /playground and
 * /home/dashboard beat the legacy catch-all and keep construct-ui AppTabBar.
 */
const SHELL_CHROME_PLUGIN_IDS = new Set([
  'riai-canvas-playground',
  'riai-dashboard',
]);

/** True when this plugin should yield to legacy-web for full chrome rollback. */
export function shouldDeferPluginToLegacy(pluginId: string): boolean {
  return isLegacySidebarEnabled() && SHELL_CHROME_PLUGIN_IDS.has(pluginId);
}
