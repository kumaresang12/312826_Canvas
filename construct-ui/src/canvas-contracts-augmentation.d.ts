/**
 * RIAI product events on the framework CanvasEventMap (see 312826_Framework
 * shell-contracts/src/events.ts). Emitted via emitCanvasEvent(); delivered as
 * `canvas:riai:*` CustomEvents.
 *
 * This file is a MODULE (export {} makes it a module scope) so that this
 * declare module block is treated as a module augmentation, not an ambient
 * module declaration — the latter would shadow @riai/canvas-contracts entirely.
 */
export {};

declare module '@riai/canvas-contracts' {
  interface CanvasEventMap {
    /** Open / focus a chat session inside the playground Canvas. */
    'riai:chat:open': {
      tabId: string;
      chatSessionId: string;
      chatTitle?: string;
    };
    /** Open a ServiceNow remediate session as an AMS dashboard tab. */
    'riai:ams:open': {
      tabId: string;
      chatSessionId: string;
      chatTitle?: string;
      forceNew?: boolean;
      forceAskAi?: boolean;
      replaceDefaultIfOnlyTab?: boolean;
    };
    /**
     * Header tenant/workspace menu selection changed (or default applied after
     * GET /v1/workspaces/my). Listen with useOn('riai:tenant:scope-changed', …).
     */
    'riai:tenant:scope-changed': {
      /** Selected Control Plane workspace/tenant id. */
      tenantId: string;
      /** Menu section the id belongs to. */
      scope: 'tenant' | 'workspace';
      /** Display label from /v1/workspaces/my. */
      label: string;
    };
  }
}
