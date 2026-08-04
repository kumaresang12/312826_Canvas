/// <reference types="vite/client" />

// @riai/canvas-ui/styles is a compiled CSS entry (no type declarations). Vite resolves it
// at build/dev; this declaration lets `tsc` accept the side-effect import.
declare module '@riai/canvas-ui/styles';

/**
 * RIAI product events on the framework CanvasEventMap (see 312826_Framework
 * shell-contracts/src/events.ts). Emitted via emitCanvasEvent(); delivered as
 * `canvas:riai:*` CustomEvents.
 */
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
     * Named after the Billy federation-migration contracts example.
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
