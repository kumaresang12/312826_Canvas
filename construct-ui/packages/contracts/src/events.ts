/**
 * construct-ui product-level event augmentations.
 *
 * Extends CanvasEventMap from @riai/canvas-contracts with events that are specific
 * to construct-ui and meaningless to the framework itself.
 *
 * Naming convention: all construct-ui events are prefixed 'riai:'
 *
 * Usage in construct-ui:
 *   import '@riai/contracts';               // ensures augmentation is in scope
 *   emitCanvasEvent('riai:tenant:scope-changed', { tenantId, scope });
 *
 * Usage in plugins that need riai events (short-term, before @riai/contracts is published):
 *   Copy the specific event declarations into the plugin's own riai-events.d.ts
 *   and remove the copy once @riai/contracts becomes a devDependency.
 */
declare module '@riai/canvas-contracts' {
  interface CanvasEventMap {
    // Add construct-ui product events here as they are needed.
    // Example (uncomment and adapt when required):
    // 'riai:tenant:scope-changed': { tenantId: string; scope: string };
    // 'riai:project:selected': { projectId: string; projectName: string };
  }
}

export {};
