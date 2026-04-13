/**
 * CanvasMcpPanel — renders large MCP UI components (table, dashboard, graph, diagram…)
 * inside the canvas area rather than the chat panel.
 *
 * This component is mounted inside Canvas.tsx and is visible whenever there are
 * canvas-routed MCP messages for the active chat session.
 *
 * Small/interactive components (button, inputForm, multiselect…) are NOT rendered here;
 * they continue to render in the chat panel via McpRenderer.
 */

import React from 'react';
import { MdClose } from 'react-icons/md';

import type { CanvasMcpEntry } from '../../stores/useCanvasMcpStore';
import { useCanvasMcpStore } from '../../stores/useCanvasMcpStore';
import { McpRenderer } from './McpRenderer';

/** Stable fallback — never creates a new array reference, preventing Zustand infinite re-render. */
const EMPTY_ENTRIES: CanvasMcpEntry[] = [];

interface CanvasMcpPanelProps {
  /** The active chat session id — used to look up canvas-routed MCP entries. */
  chatSessionId: string | undefined;
  /** Called when the user dismisses a canvas MCP entry. */
  onDismiss?: (messageId: string) => void;
  /** Optional: called when user submits a response from a canvas MCP form. */
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

/**
 * Renders the most recent canvas-targeted MCP UI component for `chatSessionId`.
 *
 * Displays a dismissible overlay panel inside the canvas. When the user clicks ×,
 * the entry is cleared from the store for this chat session.
 */
const CanvasMcpPanel: React.FC<CanvasMcpPanelProps> = ({
  chatSessionId,
  onConfirmSubmit,
}) => {
  const clearEntries = useCanvasMcpStore((s) => s.clearEntries);
  const entries = useCanvasMcpStore((s) =>
    chatSessionId ? (s.entriesByChatId[chatSessionId] ?? EMPTY_ENTRIES) : EMPTY_ENTRIES
  );

  if (!chatSessionId || entries.length === 0) return null;

  // Show the most recent canvas MCP component (one at a time in the canvas area)
  const latest = entries[entries.length - 1];

  const handleDismiss = () => {
    clearEntries(chatSessionId);
  };

  return (
    <div
      className="canvas-mcp-panel"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 30,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--color-bg-default)',
        overflow: 'hidden',
      }}
      aria-label={`Canvas component: ${latest.uiKind ?? 'unknown'}`}
      role="region"
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 16px',
          borderBottom: '1px solid var(--color-border-default)',
          flexShrink: 0,
          backgroundColor: 'var(--color-bg-default)',
        }}
      >
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: 'var(--color-text-primary)',
            textTransform: 'capitalize',
          }}
        >
          {latest.uiKind ?? 'Canvas View'}
        </span>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close canvas component"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 32,
            height: 32,
            borderRadius: 4,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            color: 'var(--color-text-secondary)',
          }}
        >
          <MdClose size={18} aria-hidden />
        </button>
      </div>

      {/* Content: render the MCP component */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 16,
        }}
      >
        <McpRenderer
          response={{ type: 'MCP_UI', content: latest.content }}
          chatSessionId={chatSessionId}
          onConfirmSubmit={onConfirmSubmit}
        />
      </div>

      {/* Navigation dots when multiple canvas entries exist */}
      {entries.length > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 6,
            padding: '8px 16px',
            borderTop: '1px solid var(--color-border-default)',
            flexShrink: 0,
          }}
        >
          {entries.map((entry, i) => (
            <span
              key={entry.messageId}
              aria-label={`Entry ${i + 1} of ${entries.length}`}
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor:
                  i === entries.length - 1
                    ? 'var(--color-accent-primary, #5b6af9)'
                    : 'var(--color-border-default)',
                display: 'inline-block',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default CanvasMcpPanel;
