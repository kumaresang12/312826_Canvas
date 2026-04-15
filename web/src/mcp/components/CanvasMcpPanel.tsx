/**
 * CanvasMcpPanel — renders large MCP UI components (table, dashboard, graph, diagram…)
 * inside the canvas area as a TABBED layout.
 *
 * UI LAYER — pure presenter. All state comes from useCanvasTabStore.
 * Small/interactive components (button, inputForm, multiselect…) are NOT rendered here;
 * they continue to render in the chat panel via McpRenderer.
 *
 * Tab lifecycle is managed by:
 *   orchestrator  (canvasOrchestrator.ts) → decides new vs reuse
 *   store         (useCanvasTabStore.ts)  → holds tab list + active state
 *   this component                        → renders the tab bar + active content
 */

import React, { useCallback, useMemo } from 'react';
import { MdClose } from 'react-icons/md';

import type { CanvasTab } from '../../mcp/types/canvasTypes';
import { useCanvasTabStore } from '../../stores/useCanvasTabStore';

/** Stable empty array — prevents Zustand selector from returning a new reference every render */
const EMPTY_TABS: CanvasTab[] = [];

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CanvasMcpPanelProps {
  /** The active chat session id — drives which tab list to display. */
  chatSessionId: string | undefined;
  /** Called when user submits a response from a canvas MCP component. */
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

// ---------------------------------------------------------------------------
// Tab header button
// ---------------------------------------------------------------------------

interface TabButtonProps {
  tab: CanvasTab;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
}

const TabButton: React.FC<TabButtonProps> = ({ tab, onActivate, onClose }) => {
  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onClose(tab.id);
    },
    [tab.id, onClose]
  );

  return (
    <button
      type="button"
      role="tab"
      aria-selected={tab.active}
      onClick={() => onActivate(tab.id)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 12px',
        border: 'none',
        borderBottom: tab.active
          ? '2px solid var(--color-accent-primary, #5b6af9)'
          : '2px solid transparent',
        background: 'transparent',
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: tab.active ? 600 : 400,
        color: tab.active
          ? 'var(--color-accent-primary, #5b6af9)'
          : 'var(--color-text-secondary)',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        transition: 'color 0.15s, border-color 0.15s',
      }}
    >
      <span>{tab.title}</span>
      <span
        onClick={handleClose}
        role="button"
        tabIndex={0}
        aria-label={`Close ${tab.title}`}
        onKeyDown={(e) => e.key === 'Enter' && handleClose(e as unknown as React.MouseEvent)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 16,
          height: 16,
          borderRadius: 3,
          color: 'var(--color-text-tertiary)',
          opacity: 0.7,
        }}
      >
        <MdClose size={12} aria-hidden />
      </span>
    </button>
  );
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

/**
 * Renders a tabbed panel in the canvas area for all canvas-routed MCP components.
 *
 * Each tab holds a different MCP component instance. The active tab's component is
 * mounted with its data via direct props — no Angular-style Injector needed in React.
 */
const CanvasMcpPanel: React.FC<CanvasMcpPanelProps> = ({ chatSessionId, onConfirmSubmit }) => {
  const tabs = useCanvasTabStore((s) =>
    chatSessionId ? (s.tabsByChatId[chatSessionId] ?? EMPTY_TABS) : EMPTY_TABS
  );
  const activateTab = useCanvasTabStore((s) => s.activateTab);
  const closeTab = useCanvasTabStore((s) => s.closeTab);

  const activeTab = useMemo(() => tabs.find((t) => t.active) ?? null, [tabs]);

  const handleActivate = useCallback(
    (tabId: string) => {
      if (chatSessionId) activateTab(chatSessionId, tabId);
    },
    [chatSessionId, activateTab]
  );

  const handleClose = useCallback(
    (tabId: string) => {
      if (chatSessionId) closeTab(chatSessionId, tabId);
    },
    [chatSessionId, closeTab]
  );

  // Nothing to render when no tabs exist for this session
  if (!chatSessionId || tabs.length === 0) return null;

  const ActiveComponent = activeTab?.component ?? null;

  return (
    <div
      className="canvas-mcp-panel"
      role="region"
      aria-label="Canvas components"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 30,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--color-bg-default)',
        overflow: 'hidden',
      }}
    >
      {/* ── Tab bar ── */}
      <div
        role="tablist"
        aria-label="Canvas tabs"
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 0,
          padding: '0 8px',
          borderBottom: '1px solid var(--color-border-default)',
          flexShrink: 0,
          overflowX: 'auto',
          overflowY: 'hidden',
          backgroundColor: 'var(--color-bg-default)',
          /* Hide scrollbar but keep scrollable */
          scrollbarWidth: 'none',
        }}
      >
        {tabs.map((tab) => (
          <TabButton
            key={tab.id}
            tab={tab}
            onActivate={handleActivate}
            onClose={handleClose}
          />
        ))}
      </div>

      {/* ── Active tab content ── */}
      <div
        role="tabpanel"
        aria-label={activeTab?.title ?? 'Canvas content'}
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 16,
        }}
      >
        {ActiveComponent && activeTab ? (
          <ActiveComponent
            key={activeTab.id}
            uiKind={activeTab.uiKind}
            data={activeTab.data}
            onConfirmSubmit={onConfirmSubmit}
          />
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              color: 'var(--color-text-tertiary)',
              fontSize: 14,
            }}
          >
            Select a tab to view content
          </div>
        )}
      </div>
    </div>
  );
};

export default CanvasMcpPanel;
