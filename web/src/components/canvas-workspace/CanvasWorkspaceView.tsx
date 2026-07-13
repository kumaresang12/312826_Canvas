import React, { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { fetchCanvasMcpUiForJourney } from "../../api/session-api";
import { McpPrimitiveDispatch } from "../../mcp/components/McpPrimitiveDispatch";
import { parseMcpMessageContent } from "../../mcp/hooks/useMcpParser";
import { useCanvasSessionStore } from "../../stores/canvasSessionStore";
import { useCanvasStore } from "../../stores/useCanvasStore";

/**
 * Replaces HierarchicalJourneyFlowView on the canvas pane when the active
 * flow is enrolled as a canvas-workspace flow (see
 * `CANVAS_WORKSPACE_FLOW_NAMES` in `useFlowKindStore`).
 *
 * Renders the current canvas MCP UI view (from `useCanvasStore`) plus a
 * back/forward navigator across all canvas views captured in this session.
 *
 * Note: the right-side ChatPanel is mounted by AppShell and is not embedded
 * here — the canvas-workspace layout is just the existing chat layout with
 * a different canvas-pane component.
 *
 * Domain-agnostic: works for any usecase whose agent emits
 * `canvas_view` events (or whose assistant content contains a markdown
 * table the BFF can split). No usecase-specific code lives here.
 */
export const CanvasWorkspaceView: React.FC = () => {
  const { t } = useTranslation("canvas");
  const views = useCanvasStore((s) => s.views);
  const currentIndex = useCanvasStore((s) => s.currentIndex);
  const goBack = useCanvasStore((s) => s.goBack);
  const goForward = useCanvasStore((s) => s.goForward);
  const hydrate = useCanvasStore((s) => s.hydrate);
  const journeyId = useCanvasSessionStore((s) => s.journeyId);

  // Hydrate canvas views from the visualization table when the journey context changes.
  useEffect(() => {
    if (!journeyId) return;
    let cancelled = false;
    (async () => {
      try {
        const items = await fetchCanvasMcpUiForJourney(journeyId);
        if (cancelled) return;
        const hydrated = items
          .map((item) => {
            try {
              return {
                id: item.visualization_id,
                content: JSON.stringify(item.ui),
                meta: {
                  step_id: item.step_id,
                  step_name:
                    typeof (item.raw_output as Record<string, unknown> | null)?.[
                      "step_name"
                    ] === "string"
                      ? (((item.raw_output as Record<string, unknown>)["step_name"]) as string)
                      : null,
                  workflow_id: null,
                  kind:
                    typeof (item.raw_output as Record<string, unknown> | null)?.[
                      "kind"
                    ] === "string"
                      ? (((item.raw_output as Record<string, unknown>)["kind"]) as string)
                      : null,
                },
              };
            } catch {
              return null;
            }
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        hydrate(hydrated);
      } catch (err) {
        console.warn("[CanvasWorkspaceView] failed to hydrate canvas views:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [journeyId, hydrate]);

  const currentView =
    currentIndex >= 0 && currentIndex < views.length ? views[currentIndex] : null;

  const canGoBack = currentIndex > 0;
  const canGoForward = currentIndex >= 0 && currentIndex < views.length - 1;

  const handleBack = useCallback(() => {
    if (canGoBack) goBack();
  }, [canGoBack, goBack]);
  const handleForward = useCallback(() => {
    if (canGoForward) goForward();
  }, [canGoForward, goForward]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--color-bg-default)]">
      {/* Top navigation bar: shown only when there is at least one view */}
      {views.length > 0 && (
        <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-2 text-sm text-[var(--color-text-secondary)]">
          <span>
            {currentView?.meta?.step_name ?? currentView?.meta?.kind ?? t("canvasWorkspace?.defaultTitle")}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              className="rounded px-2 py-1 disabled:opacity-40"
              aria-label={t("canvasWorkspace?.previousView")}
            >
              {"‹"}
            </button>
            <span className="tabular-nums">
              {currentIndex + 1} / {views.length}
            </span>
            <button
              type="button"
              onClick={handleForward}
              disabled={!canGoForward}
              className="rounded px-2 py-1 disabled:opacity-40"
              aria-label={t("canvasWorkspace?.nextView")}
            >
              {"›"}
            </button>
          </div>
        </div>
      )}

      <CanvasBody currentView={currentView} />
    </div>
  );
};

const CanvasBody: React.FC<{ currentView: ReturnType<typeof useCanvasStore.getState>["views"][number] | null }> = ({
  currentView,
}) => {
  const { t } = useTranslation("canvas");
  const parsed = useMemo(
    () => (currentView ? parseMcpMessageContent(currentView.content) : null),
    [currentView],
  );

  return (
    <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto p-6">
      {currentView ? (
        <div className="w-full max-w-4xl">
          {parsed ? (
            <McpPrimitiveDispatch payload={parsed} />
          ) : (
            <pre className="overflow-auto whitespace-pre-wrap rounded border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4 text-xs text-[var(--color-text-secondary)]">
              {currentView.content}
            </pre>
          )}
        </div>
      ) : (
        <div className="self-center text-sm text-[var(--color-text-secondary)]">
          {t("canvasWorkspace?.awaitingOutput")}
        </div>
      )}
    </div>
  );
};

export default CanvasWorkspaceView;
