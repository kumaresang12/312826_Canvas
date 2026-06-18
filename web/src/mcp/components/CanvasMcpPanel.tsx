/**
 * CanvasMcpPanel — renders the active canvas MCP component inside the canvas area.
 */

import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { CanvasTab } from "../../mcp/types/canvasTypes";
import { useCanvasTabStore } from "../../stores/useCanvasTabStore";

const EMPTY_TABS: CanvasTab[] = [];

interface CanvasMcpPanelProps {
  chatSessionId: string | undefined;
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

const CanvasMcpPanel: React.FC<CanvasMcpPanelProps> = ({
  chatSessionId,
  onConfirmSubmit,
}) => {
  const { t } = useTranslation('mcp');
  const tabs = useCanvasTabStore((s) =>
    chatSessionId ? (s.tabsByChatId[chatSessionId] ?? EMPTY_TABS) : EMPTY_TABS,
  );

  const activeTab = useMemo(() => tabs.find((t) => t.active) ?? null, [tabs]);

  if (!chatSessionId || tabs.length === 0) return null;

  const ActiveComponent = activeTab?.component ?? null;

  return (
    <div
      className="canvas-mcp-panel"
      role="region"
      aria-label={t('canvasPanel?.regionLabel')}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 30,
        display: "flex",
        flexDirection: "column",
        backgroundColor: "var(--color-bg-default)",
        overflow: "hidden",
      }}
    >
      <div
        role="tabpanel"
        aria-label={activeTab?.title ?? t('canvasPanel?.tabPanelLabel')}
        style={{
          flex: 1,
          overflow: "auto",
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
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              color: "var(--color-text-tertiary)",
              fontSize: 14,
            }}
          >
            {t('canvasPanel?.selectTab')}
          </div>
        )}
      </div>
    </div>
  );
};

export default CanvasMcpPanel;
