/**
 * devCanvasTrigger — console trigger for demoing canvas MCP components.
 *
 * Import this file once in main.tsx (dev only) and then from DevTools console run:
 *
 *   window.__triggerMcpDashboard()                   // open/update dashboard tab
 *   window.__triggerMcpDashboard('new')               // always open a new tab
 *
 * Or trigger any uiKind with custom data:
 *   window.__triggerMcpCanvas({ uiKind: 'table', data: { rows: [...] } })
 *   window.__triggerMcpCanvas({ uiKind: 'dashboard', tabMode: 'new', data: { ... } })
 *
 * No session id or API call needed — dispatches directly to Canvas.tsx via window event.
 */

import type { McpCanvasPayload } from '../mcp/types/canvasTypes';

// ---------------------------------------------------------------------------
// Sample payloads
// ---------------------------------------------------------------------------

const SAMPLE_DASHBOARD_DATA = {
  ambition: {
    description:
      'Transform the organisation into a digital-first enterprise by modernising core banking infrastructure, improving operational efficiency, and delivering seamless omni-channel customer experiences.',
  },
  valueDrivers: [
    {
      title: 'Digital Channels',
      description: 'Total Cost to Serve Banking Customers via Mobile & Web per Retail Customer',
      metrics: { current: 60, target: 40, unit: '%' },
    },
    {
      title: 'Efficiency',
      description: 'Operational Cost Ratio of Automated vs Manual Processes',
      metrics: { current: 70, target: 35, unit: '%' },
    },
    {
      title: 'Scalability',
      description: 'Throughput Capacity per Node in Peak Hours for Enterprise Workloads',
      metrics: { current: 45, target: 80, unit: '%' },
    },
  ],
  valueLevers: [
    {
      title: 'Introduce Online Onboarding & E-KYC',
      description: 'Reduce turn-around time for new customer onboarding through digital channels.',
      metrics: { current: '14 days', change: '-40%', target: '8 days' },
    },
    {
      title: 'Enhance Data Security Measures',
      description: 'Deploy next-gen firewall and anti-virus solutions across all nodes.',
      metrics: { current: '120 attempts/mo', change: '-25%', target: '90 attempts/mo' },
    },
    {
      title: 'Self-Service Digital Apps for Treasury',
      description: 'Enable treasury teams to perform key operations without IT dependency.',
      metrics: { current: '35%', change: '+15%', target: '50%' },
    },
  ],
  summary: {
    message:
      'The reinvention programme targets a 30% reduction in operational costs and a 2× improvement in digital channel adoption over 18 months.',
  },
  actions: [
    { label: 'Back to Reinvent', action: 'navigate_back' },
    { label: 'Confirm & Proceed', action: 'confirm_proceed' },
  ],
  filters: {
    performanceAgainst: ['Ambition', 'Benchmark'],
    default: 'Ambition',
  },
};

// ---------------------------------------------------------------------------
// Trigger functions
// ---------------------------------------------------------------------------

/**
 * Trigger the dashboard canvas component.
 *
 * @param chatSessionId - optional; auto-resolved from store when omitted
 * @param tabMode       - 'reuse' (default) keeps one dashboard tab; 'new' opens a fresh tab each call
 */
function triggerMcpDashboard(
  tabMode: McpCanvasPayload['tabMode'] = 'reuse'
): void {
  const uiKind = 'dashboard';
  const effectiveMode = tabMode ?? 'reuse';
  const tabId = effectiveMode === 'reuse' ? `mcp-canvas-${uiKind}` : `mcp-canvas-${uiKind}-${Date.now()}`;
  window.dispatchEvent(
    new CustomEvent('open-mcp-canvas', {
      detail: {
        tabId,
        uiKind,
        data: SAMPLE_DASHBOARD_DATA,
        title: 'Reinvention Dashboard',
        tabMode: effectiveMode,
      },
    })
  );
  console.info(`[devCanvasTrigger] ✓ Dashboard triggered (tabMode: ${effectiveMode})`);
}

/**
 * Generic canvas trigger — pass any McpCanvasPayload minus the id (auto-generated).
 *
 * @example
 *   window.__triggerMcpCanvas({ uiKind: 'table', data: { rows: [] } })
 */
function triggerMcpCanvas(
  payload: Omit<McpCanvasPayload, 'id'> & { id?: string }
): void {
  const effectiveMode = payload.tabMode ?? 'new';
  const resolvedId =
    payload.id ??
    (effectiveMode === 'reuse'
      ? `mcp-canvas-${payload.uiKind}`
      : `mcp-canvas-${payload.uiKind}-${Date.now()}`);
  window.dispatchEvent(
    new CustomEvent('open-mcp-canvas', {
      detail: {
        tabId: resolvedId,
        uiKind: payload.uiKind,
        data: payload.data,
        title: payload.title,
        tabMode: effectiveMode,
      },
    })
  );
  console.info(`[devCanvasTrigger] ✓ "${payload.uiKind}" triggered`);
}

// ---------------------------------------------------------------------------
// Register on window (dev only)
// ---------------------------------------------------------------------------

declare global {
  interface Window {
    __triggerMcpDashboard: typeof triggerMcpDashboard;
    __triggerMcpCanvas: typeof triggerMcpCanvas;
  }
}

export function registerDevCanvasTriggers(): void {
  if (import.meta.env.PROD) return;
  window.__triggerMcpDashboard = triggerMcpDashboard;
  window.__triggerMcpCanvas = triggerMcpCanvas;
  console.info(
    '%c[DevCanvas] Console triggers registered:\n' +
      '  window.__triggerMcpDashboard()           → open/update dashboard tab (singleton)\n' +
      "  window.__triggerMcpDashboard('new')       → always open a new dashboard tab\n" +
      "  window.__triggerMcpCanvas({ uiKind, data }) → any canvas component",
    'color: #5b6af9; font-weight: bold;'
  );
}
