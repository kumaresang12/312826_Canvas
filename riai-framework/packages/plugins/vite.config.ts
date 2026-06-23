/**
 * This file re-exports the createPluginConfig factory from @riai/canvas-federation
 * for use by plugins inside this monorepo.
 *
 * External plugin teams should install @riai/canvas-federation directly and use:
 *   import { createPluginConfig } from '@riai/canvas-federation';
 */
export { createPluginConfig } from '@riai/canvas-federation';

// Default export for direct `vite build` invocations (uses placeholder id).
import { createPluginConfig } from '@riai/canvas-federation';
export default createPluginConfig('canvas-plugin', 'src/index.tsx');
