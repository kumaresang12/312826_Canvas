import React, { useMemo } from 'react';

import Dashboard from './Dashboard';
import type { DashboardPayload } from './types';

interface DashboardRendererProps {
  /** Raw MCP_UI message; `content` is a JSON string containing DashboardPayload. */
  response: { type: 'MCP_UI'; content?: string };
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

/**
 * DashboardRenderer — parses the raw MCP_UI content string and renders a Dashboard.
 * Used by McpRenderer when `uiKind === 'dashboard'`.
 */
const DashboardRenderer: React.FC<DashboardRendererProps> = ({ response, onConfirmSubmit }) => {
  const payload = useMemo<DashboardPayload | null>(() => {
    if (!response.content) return null;
    try {
      const raw = JSON.parse(response.content) as Record<string, unknown>;
      // Support both a direct DashboardPayload and a flat API wrapper
      if (raw.uiKind === 'dashboard' && raw.data != null) {
        return raw as unknown as DashboardPayload;
      }
      return null;
    } catch {
      return null;
    }
  }, [response.content]);

  if (payload == null) {
    return (
      <div className="mcp-renderer mcp-renderer--error" role="alert">
        Unable to load Dashboard content.
      </div>
    );
  }

  const handleAction = (action: string) => {
    console.log('[DashboardRenderer] action triggered:', action);
    if (action === 'confirm_proceed' && onConfirmSubmit) {
      void Promise.resolve(
        onConfirmSubmit(JSON.stringify({ action, uiKind: 'dashboard' })),
      );
    }
  };

  return (
    <Dashboard
      title={payload.title ?? 'Reinvention Dashboard'}
      data={payload.data}
      onAction={handleAction}
    />
  );
};

export default DashboardRenderer;
