import "github-markdown-css/github-markdown.css";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { useEffect, useMemo, useRef, useState } from "react";
import AmsTicketDetails from "../../mcp/components/AmsTicketDetails";
import type { AmsTicketDetailsPayload } from "../../mcp/components/AmsTicketDetails";
import {
  type JourneyStepStatusFromApi,
  useGetAllVisualizationsByStepId,
  type ServiceNowDashboardTicketItem,
  type VisualizationApiResponse,
} from "../../api/session-api";
import { useJourneyStatusSync } from "../../hooks/useJourneyStatusSync";
import { backfillCompletedSteps } from "../../api/session-api";

type StepVisualStatus = "completed" | "in_progress" | "error" | "default";

interface AmsAskAiStepOnlyPreviewProps {
  incident: ServiceNowDashboardTicketItem;
  stepStatuses?: JourneyStepStatusFromApi[];
  journeyId?: string;
}

interface AmsIncidentJourneyStep {
  id: string;
  title: string;
  stepId: string;
  stepIndex: number;
  status: string;
}

const getStepSelectionKey = (step: AmsIncidentJourneyStep): string =>
  step.stepId || step.id;

const getVisualizationRequestIds = (step: AmsIncidentJourneyStep): string[] => {
  const primary = step.id.trim();
  const secondary = step.stepId.trim();
  return Array.from(new Set([primary, secondary])).filter(
    (value) => value.length > 0,
  );
};

const isVisualizationNotFoundMessage = (message: string): boolean => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("visualizations not found") ||
    normalized.includes("not found for the given step_id") ||
    normalized.includes("no markdown visualization") ||
    normalized.includes("http error 404")
  );
};

const normalizeStepStatus = (value: unknown): string =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const toPreviewStepStatus = (status: string): StepVisualStatus => {
  const normalized = normalizeStepStatus(status);

  if (
    normalized === "completed" ||
    normalized === "execution_completed" ||
    normalized === "resolved" ||
    normalized === "success" ||
    normalized === "done"
  ) {
    return "completed";
  }

  if (
    normalized === "in_progress" ||
    normalized === "in progress" ||
    normalized === "running" ||
    normalized === "execution_started" ||
    normalized === "partially_executed"
  ) {
    return "in_progress";
  }

  if (
    normalized === "failed" ||
    normalized === "error" ||
    normalized === "execution_failed"
  ) {
    return "error";
  }

  return "default";
};

/** Only completed + error steps have visualization output ready to show. */
const isStepSelectable = (status: string): boolean => {
  const s = toPreviewStepStatus(status);
  return s === "completed" || s === "error";
};

const getStepDotColor = (status: string): string => {
  const normalizedStatus = toPreviewStepStatus(status);

  if (normalizedStatus === "completed") {
    return "var(--color-success)";
  }
  if (normalizedStatus === "in_progress") {
    return "var(--color-warning)";
  }
  if (normalizedStatus === "error") {
    return "var(--color-danger)";
  }
  return "var(--color-text-tertiary)";
};

const normalizeVisualizationType = (value: unknown): string =>
  typeof value === "string"
    ? value.trim().toLowerCase().replace(/_/g, "-")
    : "";

// Aligned with FullScreenMarkdownPreview's getMarkdownFromPreviewResponse so every
// field path is covered including raw.result.output and raw.step_output.
const getVisualizationContent = (
  response: VisualizationApiResponse | null | undefined,
): string => {
  if (!response || typeof response !== "object") return "";

  const data = response.data as Record<string, unknown> | undefined;
  const raw = response.raw_output as Record<string, unknown> | undefined;

  const fromData =
    (data?.visualization_output as string) ??
    (data?.markdown as string) ??
    (data?.content as string) ??
    (data?.output as string);
  if (typeof fromData === "string" && fromData.length > 0) return fromData;

  const result = raw?.result as Record<string, unknown> | undefined;
  const fromRaw =
    (raw?.visualization_output as string) ??
    (raw?.markdown as string) ??
    (raw?.content as string) ??
    (raw?.output as string) ??
    (raw?.step_output as string) ??
    (result?.output as string);
  if (typeof fromRaw === "string" && fromRaw.length > 0) return fromRaw;

  const fromRoot =
    (response as Record<string, unknown>)?.visualization_output ??
    (response as Record<string, unknown>)?.markdown ??
    (response as Record<string, unknown>)?.content;
  if (typeof fromRoot === "string" && fromRoot.length > 0) return fromRoot;

  return "";
};

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value || "-";
  }

  return parsed.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function AmsAskAiStepOnlyPreview({
  incident,
  stepStatuses: initialStepStatuses,
  journeyId,
}: AmsAskAiStepOnlyPreviewProps) {
  const [stepStatuses, setStepStatuses] = useState(initialStepStatuses);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [selectedVisualization, setSelectedVisualization] =
    useState<VisualizationApiResponse | null>(null);
  const [isVisualizationLoading, setIsVisualizationLoading] = useState(false);
  const [visualizationError, setVisualizationError] = useState<string | null>(
    null,
  );
  const [hasNoVisualization, setHasNoVisualization] = useState(false);
  const getAllVisualizationsByStepId = useGetAllVisualizationsByStepId();
  const { checkAndUpdateStatus } = useJourneyStatusSync(journeyId);
  const getAllVisualizationsByStepIdRef = useRef(getAllVisualizationsByStepId);
  const selectedStepIdRef = useRef<string | null>(null);
  const visualizationCacheRef = useRef<
    Map<
      string,
      {
        visualization: VisualizationApiResponse | null;
        hasNoVisualization: boolean;
      }
    >
  >(new Map());
  const visualizationInFlightRef = useRef<Set<string>>(new Set());

  const orderedSteps = useMemo<AmsIncidentJourneyStep[]>(() => {
    const source = Array.isArray(stepStatuses) ? stepStatuses : [];

    return [...source]
      .map((step) => ({
        id: String(step.step_uuid ?? step.step_id ?? "").trim(),
        title: String(step.step_name ?? "").trim(),
        stepId: String(step.step_id ?? "").trim(),
        stepIndex: Number(step.step_index ?? 0),
        status: String(step.status ?? "").trim(),
      }))
      .filter(
        (step) =>
          getStepSelectionKey(step).length > 0 && step.title.length > 0,
      )
      .sort((left, right) => left.stepIndex - right.stepIndex);
  }, [stepStatuses]);

  // Auto-select the first selectable (completed/error) step so we never fire a
  // viz fetch against a pending/in-progress step on mount.
  const defaultSelectableStep = useMemo(
    () =>
      orderedSteps.find((s) => isStepSelectable(s.status)) ??
      orderedSteps[0] ??
      null,
    [orderedSteps],
  );

  const selectedStep = useMemo(() => {
    if (!selectedStepId) return defaultSelectableStep;
    return (
      orderedSteps.find(
        (step) => getStepSelectionKey(step) === selectedStepId,
      ) ??
      defaultSelectableStep
    );
  }, [orderedSteps, selectedStepId, defaultSelectableStep]);

  useEffect(() => {
    getAllVisualizationsByStepIdRef.current = getAllVisualizationsByStepId;
  }, [getAllVisualizationsByStepId]);

  useEffect(() => {
    selectedStepIdRef.current =
      selectedStep != null ? getStepSelectionKey(selectedStep) : null;
  }, [selectedStep]);

  // Sync selectedStepId when the steps list changes
  useEffect(() => {
    if (!selectedStep && selectedStepId !== null) {
      setSelectedStepId(null);
    } else if (selectedStep && !selectedStepId) {
      setSelectedStepId(getStepSelectionKey(selectedStep));
    }
  }, [selectedStep, selectedStepId]);

  // Fetch visualization only for selectable (completed/error) steps
  useEffect(() => {
    const selectedId =
      selectedStep != null ? getStepSelectionKey(selectedStep) : null;
    const selectedStatus = selectedStep?.status ?? "";
    const canFetch = Boolean(selectedId && isStepSelectable(selectedStatus));

    if (!canFetch || !selectedId) {
      setSelectedVisualization(null);
      setHasNoVisualization(false);
      setVisualizationError(null);
      setIsVisualizationLoading(false);
      return;
    }

    const cacheKey = selectedId;
    const requestIds =
      selectedStep != null ? getVisualizationRequestIds(selectedStep) : [];
    if (requestIds.length === 0) {
      setSelectedVisualization(null);
      setHasNoVisualization(true);
      setVisualizationError(null);
      setIsVisualizationLoading(false);
      return;
    }

    const cached = visualizationCacheRef.current.get(cacheKey);
    if (cached) {
      setSelectedVisualization(cached.visualization);
      setHasNoVisualization(cached.hasNoVisualization);
      setVisualizationError(null);
      setIsVisualizationLoading(false);
      return;
    }

    if (visualizationInFlightRef.current.has(cacheKey)) {
      setIsVisualizationLoading(true);
      return;
    }

    let cancelled = false;
    visualizationInFlightRef.current.add(cacheKey);

    const loadVisualization = async () => {
      try {
        setIsVisualizationLoading(true);
        setVisualizationError(null);
        setHasNoVisualization(false);
        setSelectedVisualization(null);

        let resolved: VisualizationApiResponse | null = null;
        let lastFetchError: Error | null = null;

        for (const requestId of requestIds) {
          try {
            const response =
              await getAllVisualizationsByStepIdRef.current(requestId);
            if (cancelled && selectedStepIdRef.current !== cacheKey) {
              return;
            }

            const vizList = response.visualizations ?? [];

            const mcpUiViz =
              vizList.find(
                (v) =>
                  normalizeVisualizationType(v.visualization_type) ===
                  "amsticketdetails",
              ) ?? null;

            const mdViz =
              vizList.find(
                (v) => normalizeVisualizationType(v.visualization_type) === "markdown",
              ) ?? null;
            const scViz =
              vizList.find(
                (v) => normalizeVisualizationType(v.visualization_type) === "source-code",
              ) ?? null;
            const otherViz =
              vizList.find((v) => {
                const t = normalizeVisualizationType(v.visualization_type);
                return t === "app-url" || t === "html";
              }) ?? null;

            const fallbackViz = vizList.length > 0 ? vizList[0] : null;
            const candidate =
              mcpUiViz ?? mdViz ?? scViz ?? otherViz ?? fallbackViz;
            if (!candidate) {
              continue;
            }

            const isMcpUi =
              normalizeVisualizationType(candidate.visualization_type) ===
              "amsticketdetails";
            const content = isMcpUi
              ? "__mcp-ui__"
              : getVisualizationContent(candidate);
            if (!content || content.trim().length === 0) {
              continue;
            }

            resolved = candidate;
            break;
          } catch (error) {
            if (cancelled && selectedStepIdRef.current !== cacheKey) {
              return;
            }
            const message =
              error instanceof Error ? error.message : "Failed to load visualization";
            if (isVisualizationNotFoundMessage(message)) {
              continue;
            }
            lastFetchError =
              error instanceof Error
                ? error
                : new Error("Failed to load visualization");
            break;
          }
        }

        if (!resolved) {
          if (lastFetchError) {
            throw lastFetchError;
          }
          visualizationCacheRef.current.set(cacheKey, {
            visualization: null,
            hasNoVisualization: true,
          });
          setHasNoVisualization(true);
          return;
        }

        visualizationCacheRef.current.set(cacheKey, {
          visualization: resolved,
          hasNoVisualization: false,
        });
        setSelectedVisualization(resolved);
      } catch (error) {
        if (cancelled && selectedStepIdRef.current !== cacheKey) {
          return;
        }
        const message =
          error instanceof Error ? error.message : "Failed to load visualization";
        if (isVisualizationNotFoundMessage(message)) {
          visualizationCacheRef.current.set(cacheKey, {
            visualization: null,
            hasNoVisualization: true,
          });
          setHasNoVisualization(true);
          setVisualizationError(null);
        } else {
          setVisualizationError(message);
        }
      } finally {
        visualizationInFlightRef.current.delete(cacheKey);
        if (!cancelled || selectedStepIdRef.current === cacheKey) {
          setIsVisualizationLoading(false);
        }
      }
    };

    void loadVisualization();
    return () => {
      cancelled = true;
    };
  }, [selectedStep?.id, selectedStep?.stepId, selectedStep?.status]);

  useEffect(() => {
    setStepStatuses(initialStepStatuses);
  }, [initialStepStatuses]);

  // Auto-check journey status on mount when journeyId is available.
  useEffect(() => {
    if (!journeyId || !stepStatuses) return;

    const hasInProgressSteps = stepStatuses.some((s) => {
      const normalized = normalizeStepStatus(s.status);
      return normalized === "in_progress" || normalized === "not_started";
    });

    if (!hasInProgressSteps) return;

    const checkStatus = async () => {
      const result = await checkAndUpdateStatus(stepStatuses);
      if (result.error) {
        console.warn("Status check error:", result.error);
      }
    };

    void checkStatus();
  }, [journeyId, stepStatuses, checkAndUpdateStatus]);

  const visualizationContent = useMemo(
    () => getVisualizationContent(selectedVisualization),
    [selectedVisualization],
  );

  const incidentOpenedOn = formatDateTime(incident.last_updated);
  const selectedStepStatus = selectedStep
    ? toPreviewStepStatus(selectedStep.status)
    : "default";

  const handleStepClick = async (step: AmsIncidentJourneyStep) => {
    setSelectedStepId(step.id);
    const statusNorm = toPreviewStepStatus(step.status);
    if (statusNorm === "default" && journeyId && stepStatuses) {
      await checkAndUpdateStatus(stepStatuses);
      try {
        await backfillCompletedSteps(journeyId);
      } catch (_e) {
        // ignore errors
      }
      const idx = orderedSteps.findIndex((s) => s.id === step.id);
      if (idx >= 0) {
        const stepsToCheck = orderedSteps.slice(0, idx + 1);
        for (const s of stepsToCheck) {
          const sNorm = toPreviewStepStatus(s.status);
          if (sNorm === "completed" || sNorm === "error") {
            try {
              await getAllVisualizationsByStepId(s.id);
            } catch (_e) {
              // ignore errors
            }
          }
        }
      }
    }
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-xl border border-border-light bg-bg-white">
      <aside className="w-[280px] shrink-0 border-r border-border-light px-6 py-8">
        <ul className="space-y-3">
          {orderedSteps.map((step) => {
            const selectionKey = getStepSelectionKey(step);
            const isActive =
              (selectedStep != null
                ? getStepSelectionKey(selectedStep)
                : null) === selectionKey;
            const selectable = isStepSelectable(step.status);
            const dotColor = getStepDotColor(step.status);
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => {
                    void handleStepClick(step);
                  }}
                  onClick={() => setSelectedStepId(selectionKey)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-bg-muted
                    ${isActive ? "bg-bg-muted" : ""}
                    ${!selectable ? "opacity-60" : ""}
                  `}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border"
                    style={{ backgroundColor: dotColor, borderColor: dotColor }}
                    aria-hidden
                  />
                  <span
                    className={`text-sm ${
                      isActive
                        ? "font-medium text-text-primary"
                        : "font-normal text-text-secondary"
                    }`}
                  >
                    {step.title}
                  </span>
                </button>
              </li>
            );
          })}
          {orderedSteps.length === 0 ? (
            <li className="px-3 py-2 text-sm text-text-secondary">
              Journey steps are not available yet for this incident.
            </li>
          ) : null}
        </ul>
      </aside>

      <main className="min-w-0 flex-1 overflow-auto px-10 py-8">
        {/* Non-selectable step selected: pending or in-progress */}
        {selectedStep && !isStepSelectable(selectedStep.status) ? (
          <div className="flex h-full flex-col items-center justify-center p-8">
            {selectedStepStatus === "in_progress" ? (
              <>
                <svg
                  className="mb-4 h-12 w-12"
                  style={{ color: "var(--color-warning)" }}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <h3 className="mb-2 text-lg font-semibold text-text-primary">
                  Step in progress
                </h3>
                <p className="text-center text-sm text-text-secondary">
                  This step is currently executing. Visualization will be available once it completes.
                </p>
              </>
            ) : (
              <>
                <svg
                  className="mb-4 h-12 w-12 text-text-tertiary"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <h3 className="mb-2 text-lg font-semibold text-text-primary">
                  Step not started
                </h3>
                <p className="text-center text-sm text-text-secondary">
                  This step hasn&apos;t started yet. Visualization will be available once the step is executed.
                </p>
              </>
            )}
          </div>
        ) : isVisualizationLoading ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-center text-text-secondary">Loading visualization…</p>
          </div>
        ) : visualizationError ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border-2 p-8"
            style={{ borderColor: "var(--color-danger)", backgroundColor: "color-mix(in slab, var(--color-danger) 5%, transparent)" }}
          >
            <svg
              className="mb-4 h-12 w-12"
              style={{ color: "var(--color-danger)" }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <h3 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-danger)" }}>
              Unable to load visualization
            </h3>
            <p className="mb-4 text-center text-sm text-text-secondary">{visualizationError}</p>
            <p className="text-xs text-text-tertiary">Please try selecting another step or refresh the page.</p>
          </div>
        ) : hasNoVisualization ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-light bg-bg-muted p-8">
            <svg
              className="mb-4 h-12 w-12 text-text-tertiary"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <h3 className="mb-2 text-lg font-semibold text-text-secondary">No visualization available</h3>
            <p className="text-center text-sm text-text-secondary">This step does not have a visualization yet.</p>
          </div>
        ) : selectedVisualization &&
          normalizeVisualizationType(
            selectedVisualization.visualization_type,
          ) === "amsticketdetails" ? (
          <>
            <p className="text-lg font-normal text-text-primary bg-transparent mb-5">
              {selectedStep && selectedStep.title}
            </p>
            <AmsTicketDetails
              payload={selectedVisualization.data as AmsTicketDetailsPayload}
            />
          </>
        ) : visualizationContent.trim().length > 0 ? (
          <>
            {/* Incident context header */}
            <section className="mb-6 rounded-xl border border-border-light bg-bg-white px-6 py-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-tertiary">Status</p>
              <p className="mt-3 text-base leading-normal text-text-primary">
                {incident.id}
                <span className="mx-3">·</span>
                {incident.priority}
                <span className="mx-3">·</span>
                {incident.status}
                <span className="mx-3">·</span>
                {incident.application}
                <span className="mx-3">·</span>
                Opened {incidentOpenedOn}
              </p>
            </section>

            {/* Visualization output rendered with ReactMarkdown – same as FullScreenMarkdownPreview */}
            <section className="rounded-xl border border-border-light bg-bg-white px-6 py-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-tertiary">
                  Visualization Output
                </p>
                {selectedStep && (
                  <span className="rounded-full bg-bg-muted px-2.5 py-0.5 text-[11px] font-medium text-text-secondary">
                    {selectedStep.title}
                  </span>
                )}
              </div>
              <div className="markdown-body min-w-0 overflow-auto text-sm">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeSanitize, rehypeSlug]}
                >
                  {visualizationContent}
                </ReactMarkdown>
              </div>
            </section>
          </>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-text-secondary">
              Select a completed step from the list to view its visualization.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default AmsAskAiStepOnlyPreview;
