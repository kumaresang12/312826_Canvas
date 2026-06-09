/**
 * This file re-exports the createPluginConfig factory from @canvas/plugin-vite
 * for use by plugins inside this monorepo.
 *
 * External plugin teams should install @canvas/plugin-vite directly and use:
 *   import { createPluginConfig } from '@canvas/plugin-vite';
 */
export { createPluginConfig } from '@canvas/plugin-vite';

// Default export for direct `vite build` invocations (uses placeholder id).
import { createPluginConfig } from '@canvas/plugin-vite';
export default createPluginConfig('canvas-plugin', 'src/index.tsx');
