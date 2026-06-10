/**
 * This file re-exports the createPluginConfig factory from @canvas/federation
 * for use by plugins inside this monorepo.
 *
 * External plugin teams should install @canvas/federation directly and use:
 *   import { createPluginConfig } from '@canvas/federation';
 */
export { createPluginConfig } from '@canvas/federation';

// Default export for direct `vite build` invocations (uses placeholder id).
import { createPluginConfig } from '@canvas/federation';
export default createPluginConfig('canvas-plugin', 'src/index.tsx');
