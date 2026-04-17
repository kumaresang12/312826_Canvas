/**
 * devCanvasTrigger — console trigger for demoing canvas MCP components.
 *
 * Import this file once in main.tsx (dev only) and then from DevTools console run:
 *
 *   window.__triggerMcpDashboard()                   // open/update dashboard tab
 *   window.__triggerMcpDashboard('new')               // always open a new tab
 *   window.__triggerMcpFocusArea()                    // open focus-area in preview
 *   window.__triggerMcpFocusArea('new', 'step-2')     // open focus-area tagged to step-2
 *
 * Or trigger any uiKind with custom data:
 *   window.__triggerMcpCanvas({ uiKind: 'table', data: { rows: [...] } })
 *   window.__triggerMcpCanvas({ uiKind: 'dashboard', tabMode: 'new', data: { ... } })
 *
 * No session id or API call needed — writes directly to useCanvasTabStore,
 * which FullScreenMarkdownPreview reads to render inside the preview content area.
 */

import type { McpCanvasPayload } from '../mcp/types/canvasTypes';
import { handleCanvasPayload } from '../mcp/utils/canvasOrchestrator';
import { useCanvasSessionStore } from '../stores/canvasSessionStore';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Reads the active chat session id from the Zustand store (outside React). */
function getActiveChatId(): string | null {
  return useCanvasSessionStore.getState().chatId;
}

// ---------------------------------------------------------------------------
// Sample payloads
// ---------------------------------------------------------------------------

const SAMPLE_FOCUS_AREA_DATA = {
  focusAreaList: [
    {
      name: 'O2C – Order to Cash',
      id: 'e19a9e02-961b-439e-9ac7-f1bba80f34ca',
      displayOrder: 1,
      displayName: 'O2C – Order to Cash',
      isActive: true,
      isAdded: false,
      isDeleted: false,
      isEdited: false,
      description: 'Covers the complete cycle from customer order to payment collection.',
      capabilityList: [
        {
          name: 'On-demand Reporting & Analytics',
          id: '58f88900-19ab-4f35-8870-e35dcd31346b',
          displayOrder: 1,
          isDeleted: false,
          asIs: null, toBe: null, unit: null, metricType: null,
          benchMark: null, equation: null,
          status: 'NotStarted',
          remarks: null, valuePotential: null,
          isRelationshipCompleted: true,
          isMachineDiagnosticCompleted: false,
          isGoldenAvailable: false,
          isProcessMapAvailable: true,
          variants: [],
          isParkedStatus: false,
          vdvlMetricuniqueid: null,
        },
      ],
      valueLeverMetrics: null,
      valueDriverMetrics: null,
    },
    {
      name: 'C2C – Concept to Customer',
      id: '01595037-c393-460f-afaa-e44b86f2b2af',
      displayOrder: 2,
      displayName: 'C2C – Concept to Customer',
      isActive: true,
      isAdded: false,
      isDeleted: false,
      isEdited: false,
      description: 'Spans concept development, product design and commercial launch.',
      capabilityList: [
        {
          name: 'Execute Search Marketing',
          id: '2d353e84-8061-478c-8c4b-7528208af9a5',
          displayOrder: 1,
          isDeleted: false,
          asIs: null, toBe: null, unit: null, metricType: null,
          benchMark: null, equation: null,
          status: 'NotStarted',
          remarks: null, valuePotential: null,
          isRelationshipCompleted: true,
          isMachineDiagnosticCompleted: false,
          isGoldenAvailable: false,
          isProcessMapAvailable: true,
          variants: [],
          isParkedStatus: false,
          vdvlMetricuniqueid: null,
        },
      ],
      valueLeverMetrics: null,
      valueDriverMetrics: null,
    },
  ],
  faults: [],
  cachekey: 'dev-mock',
};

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
 * Trigger the focus-area canvas component inside FullScreenMarkdownPreview.
 *
 * @param tabMode - 'new' (default) opens a fresh tab each call
 * @param stepKey - optional step key (e.g. 'step-2') to associate the tab with a journey step
 */
function triggerMcpFocusArea(
  tabMode: McpCanvasPayload['tabMode'] = 'new',
  stepKey?: string
): void {
  const chatId = getActiveChatId();
  if (!chatId) {
    console.warn('[devCanvasTrigger] ✗ No active chatId found in canvasSessionStore. Open a chat session first.');
    return;
  }
  handleCanvasPayload(chatId, {
    uiKind: 'focus-area',
    title: 'Focus Area',
    tabMode,
    data: SAMPLE_FOCUS_AREA_DATA,
    stepKey,
  });
  console.info(`[devCanvasTrigger] ✓ focus-area triggered for chatId: ${chatId}${stepKey ? ` (stepKey: ${stepKey})` : ''}`);
}

/**
 * Trigger the dashboard canvas component inside FullScreenMarkdownPreview.
 *
 * @param tabMode - 'reuse' (default) keeps one dashboard tab; 'new' opens a fresh tab each call
 */
function triggerMcpDashboard(
  tabMode: McpCanvasPayload['tabMode'] = 'reuse'
): void {
  const chatId = getActiveChatId();
  if (!chatId) {
    console.warn('[devCanvasTrigger] ✗ No active chatId found in canvasSessionStore. Open a chat session first.');
    return;
  }
  handleCanvasPayload(chatId, {
    uiKind: 'dashboard',
    title: 'Reinvention Dashboard',
    tabMode,
    data: SAMPLE_DASHBOARD_DATA,
  });
  console.info(`[devCanvasTrigger] ✓ Dashboard triggered (tabMode: ${tabMode ?? 'reuse'})`);
}

/**
 * Generic canvas trigger — pass any McpCanvasPayload minus the id (auto-generated).
 *
 * @example
 *   window.__triggerMcpCanvas({ uiKind: 'table', data: { rows: [] } })
 *   window.__triggerMcpCanvas({ uiKind: 'focus-area', data: { focusAreaList: [...] } })
 */
function triggerMcpCanvas(
  payload: Omit<McpCanvasPayload, 'id'> & { id?: string }
): void {
  const chatId = getActiveChatId();
  if (!chatId) {
    console.warn('[devCanvasTrigger] ✗ No active chatId found in canvasSessionStore. Open a chat session first.');
    return;
  }
  handleCanvasPayload(chatId, payload);
  console.info(`[devCanvasTrigger] ✓ "${payload.uiKind}" triggered for chatId: ${chatId}`);
}

// ---------------------------------------------------------------------------
// Register on window (dev only)
// ---------------------------------------------------------------------------

declare global {
  interface Window {
    __triggerMcpDashboard: typeof triggerMcpDashboard;
    __triggerMcpFocusArea: typeof triggerMcpFocusArea;
    __triggerMcpCanvas: typeof triggerMcpCanvas;
  }
}

export function registerDevCanvasTriggers(): void {
  if (import.meta.env.PROD) return;
  window.__triggerMcpDashboard = triggerMcpDashboard;
  window.__triggerMcpFocusArea = triggerMcpFocusArea;
  window.__triggerMcpCanvas = triggerMcpCanvas;
  console.info(
    '%c[DevCanvas] Console triggers registered:\n' +
      '  window.__triggerMcpFocusArea()                      → open focus-area in preview (active step)\n' +
      "  window.__triggerMcpFocusArea('new', 'step-2')        → open focus-area tagged to step-2\n" +
      '  window.__triggerMcpDashboard()                       → open/update dashboard in preview (singleton)\n' +
      "  window.__triggerMcpDashboard('new')                  → always open a new dashboard tab\n" +
      "  window.__triggerMcpCanvas({ uiKind, data })          → any canvas component in preview",
    'color: #5b6af9; font-weight: bold;'
  );
}
