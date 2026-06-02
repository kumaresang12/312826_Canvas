import "github-markdown-css/github-markdown.css";
import "../../styles/AmsAskAiStepOnlyPreview.scss";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { useEffect, useMemo, useRef, useState } from "react";
import AmsTicketDetails from "../../mcp/components/AmsTicketDetails";
import type { AmsTicketDetailsPayload } from "../../mcp/components/AmsTicketDetails";
import CommitDiffViewer from "../../components/CommitDiffViewer";
import { tryConvertJsonToMarkdown } from "../../utils/jsonToMarkdown";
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
  /** Step ID (step_id or step_uuid) to auto-focus when the preview loads (e.g. from a notification). */
  initialSelectedStepId?: string;
}

interface AmsIncidentJourneyStep {
  id: string;
  title: string;
  stepId: string;
  stepIndex: number;
  status: string;
}

interface PullRequestInfo {
  url?: string;
  title?: string;
  branch?: string;
  number?: number;
  base_branch?: string;
}

interface PullRequestRepoInfo {
  owner: string;
  repo: string;
}

interface PullRequestCompareFile {
  filename: string;
  status: "added" | "removed" | "modified";
}

const getStepSelectionKey = (step: AmsIncidentJourneyStep): string =>
  step.id || step.stepId;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getVisualizationRequestIds = (step: AmsIncidentJourneyStep): string[] => {
  const primary = step.id.trim();
  const secondary = step.stepId.trim();
  return Array.from(new Set([primary, secondary])).filter(
    (value) => value.length > 0 && UUID_REGEX.test(value),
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
    normalized === "complete" ||
    normalized === "execution_completed" ||
    normalized === "execution complete" ||
    normalized === "execution-completed" ||
    normalized === "resolved" ||
    normalized === "success" ||
    normalized === "done"
  ) {
    return "completed";
  }

  if (
    normalized === "in_progress" ||
    normalized === "inprogress" ||
    normalized === "execution_in_progress" ||
    normalized === "execution-in-progress" ||
    normalized === "in progress" ||
    normalized === "running" ||
    normalized === "execution_started" ||
    normalized === "execution-started" ||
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

/** Only completed/error steps can show viz. */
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

const getStepStatusIdentity = (step: JourneyStepStatusFromApi): string => {
  const stepUuid = String(step.step_uuid ?? "").trim();
  if (stepUuid.length > 0) return `uuid:${stepUuid}`;

  const stepId = String(step.step_id ?? "").trim();
  if (stepId.length > 0) return `id:${stepId}`;

  return `index:${String(step.step_index ?? "")}`;
};

const mergeStepStatusesForRealtimePersistence = (
  prev: JourneyStepStatusFromApi[] | undefined,
  incoming: JourneyStepStatusFromApi[] | undefined,
): JourneyStepStatusFromApi[] | undefined => {
  if (!Array.isArray(incoming)) return incoming;
  if (!Array.isArray(prev) || prev.length === 0) return incoming;

  const prevByIdentity = new Map<string, JourneyStepStatusFromApi>();
  for (const step of prev) {
    prevByIdentity.set(getStepStatusIdentity(step), step);
  }

  return incoming.map((current) => {
    const previous = prevByIdentity.get(getStepStatusIdentity(current));
    if (!previous) return current;

    const prevVisual = toPreviewStepStatus(String(previous.status ?? ""));
    const currVisual = toPreviewStepStatus(String(current.status ?? ""));

    const keepCompletedOrError =
      (prevVisual === "completed" || prevVisual === "error") &&
      currVisual !== "completed" &&
      currVisual !== "error";

    const keepInProgress =
      prevVisual === "in_progress" && currVisual === "default";

    if (keepCompletedOrError || keepInProgress) {
      return {
        ...current,
        status: previous.status,
      };
    }

    return current;
  });
};

const normalizeVisualizationType = (value: unknown): string =>
  typeof value === "string"
    ? value.trim().toLowerCase().replace(/_/g, "-")
    : "";

  // Keep extraction aligned with FullScreenMarkdownPreview.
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

const getPullRequestInfoFromVisualization = (
  response: VisualizationApiResponse | null | undefined,
): PullRequestInfo | null => {
  if (!response || typeof response !== "object") return null;

  const raw = response.raw_output as Record<string, unknown> | undefined;
  const result = raw?.result as Record<string, unknown> | undefined;
  const outputData = result?.output_data as Record<string, unknown> | undefined;
  const pr = outputData?.pull_request as Record<string, unknown> | undefined;
  if (!pr || typeof pr !== "object") return null;

  const info: PullRequestInfo = {
    url: typeof pr.url === "string" ? pr.url.trim() : undefined,
    title: typeof pr.title === "string" ? pr.title.trim() : undefined,
    branch: typeof pr.branch === "string" ? pr.branch.trim() : undefined,
    number:
      typeof pr.number === "number"
        ? pr.number
        : typeof pr.number === "string" && pr.number.trim().length > 0
          ? Number(pr.number)
          : undefined,
    base_branch:
      typeof pr.base_branch === "string" ? pr.base_branch.trim() : undefined,
  };

  if (!info.url && !info.title && !info.branch && !info.base_branch) {
    return null;
  }

  return info;
};

const getPullRequestCompareFilesFromVisualization = (
  response: VisualizationApiResponse | null | undefined,
): PullRequestCompareFile[] => {
  if (!response || typeof response !== "object") return [];

  const raw = response.raw_output as Record<string, unknown> | undefined;
  const result = raw?.result as Record<string, unknown> | undefined;
  const outputData = result?.output_data as Record<string, unknown> | undefined;
  const commits = outputData?.commits;

  if (!Array.isArray(commits)) return [];

  const files: PullRequestCompareFile[] = [];
  for (const item of commits) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const filename = typeof row.path === "string" ? row.path.trim() : "";
    if (!filename) continue;
    const errorText =
      typeof row.error === "string" ? row.error.trim().toLowerCase() : "";
    if (errorText.length > 0 && errorText.includes("not found")) {
      continue;
    }

    const action =
      typeof row.action === "string" ? row.action.toLowerCase() : "";
    const status: PullRequestCompareFile["status"] =
      action === "created" || action === "add"
        ? "added"
        : action === "deleted" || action === "remove"
          ? "removed"
          : "modified";

    files.push({ filename, status });
  }

  // Deduplicate while preserving order.
  const seen = new Set<string>();
  return files.filter((f) => {
    if (seen.has(f.filename)) return false;
    seen.add(f.filename);
    return true;
  });
};

const parseGitHubRepoInfoFromPullRequestUrl = (
  pullRequestUrl: string | undefined,
): PullRequestRepoInfo | null => {
  if (!pullRequestUrl) return null;

  try {
    const url = new URL(pullRequestUrl);
    const hostname = url.hostname.toLowerCase();
    const allowedHosts = new Set(["github.com", "www.github.com"]);
    if (!allowedHosts.has(hostname)) return null;

    const parts = url.pathname.split("/").filter(Boolean);
    // Expected format: /{owner}/{repo}/pull/{number}
    if (parts.length < 4 || parts[2] !== "pull") return null;

    const owner = parts[0]?.trim();
    const repo = parts[1]?.trim();
    if (!owner || !repo) return null;

    return { owner, repo };
  } catch {
    return null;
  }
};

export function AmsAskAiStepOnlyPreview({
  incident,
  stepStatuses: initialStepStatuses,
  journeyId,
  initialSelectedStepId,
}: AmsAskAiStepOnlyPreviewProps) {
  const chatSessionId =
    typeof incident?.chat_id === "string" && incident.chat_id.trim()
      ? incident.chat_id.trim()
      : undefined;
  const [stepStatuses, setStepStatuses] = useState(initialStepStatuses);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [selectedVisualization, setSelectedVisualization] =
    useState<VisualizationApiResponse | null>(null);
  const [isVisualizationLoading, setIsVisualizationLoading] = useState(false);
  const [isPrDiffOpen, setIsPrDiffOpen] = useState(false);
  const [isPrDiffFullscreen, setIsPrDiffFullscreen] = useState(false);
  const [visualizationError, setVisualizationError] = useState<string | null>(
    null,
  );
  const [hasNoVisualization, setHasNoVisualization] = useState(false);
  const [journeyPrepMessage, setJourneyPrepMessage] = useState<string>("");
  const getAllVisualizationsByStepId = useGetAllVisualizationsByStepId();
  const { checkAndUpdateStatus } = useJourneyStatusSync(chatSessionId);
  const getAllVisualizationsByStepIdRef = useRef(getAllVisualizationsByStepId);
  const selectedStepIdRef = useRef<string | null>(null);
  const prevStepStatusesRef = useRef<typeof initialStepStatuses>(undefined);
  const userHasManuallySelectedRef = useRef(false);
  // Tracks the last initialSelectedStepId that was successfully applied,
  // so re-focus works when a new notification arrives for the same open tab.
  const lastAppliedInitialStepIdRef = useRef<string | null>(null);
  // One-time mount check per chat session.
  const mountCheckDoneRef = useRef<string | null>(null);
  const checkAndUpdateStatusRef = useRef(checkAndUpdateStatus);
  const stepStatusesRef = useRef(stepStatuses);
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
        (step) => getStepSelectionKey(step).length > 0 && step.title.length > 0,
      )
      .sort((left, right) => left.stepIndex - right.stepIndex);
  }, [stepStatuses]);

  // Auto-select the most recently completed/errored step so the main pane
  // always shows real content (never an in_progress or pending placeholder)
  // by default. We deliberately do NOT fall back to a non-selectable step
  // here — if no step has completed yet, leave selection empty and let the
  // main pane render a loader instead of the "Step in progress" placeholder.
  const defaultSelectableStep = useMemo(() => {
    let latest: AmsIncidentJourneyStep | null = null;
    for (const step of orderedSteps) {
      if (isStepSelectable(step.status)) {
        if (!latest || step.stepIndex > latest.stepIndex) {
          latest = step;
        }
      }
    }
    return latest;
  }, [orderedSteps]);

  const selectedStep = useMemo(() => {
    if (!selectedStepId) return defaultSelectableStep;
    // Match canonical key first.
    const byKey = orderedSteps.find(
      (step) => getStepSelectionKey(step) === selectedStepId,
    );
    if (byKey) return byKey;
    // Then match step.id or step.stepId.
    const byAltId = orderedSteps.find(
      (step) => step.id === selectedStepId || step.stepId === selectedStepId,
    );
    if (byAltId) return byAltId;
    // If needed, fall back to a synthetic UUID step.
    if (UUID_REGEX.test(selectedStepId)) {
      return {
        id: selectedStepId,
        title: "Step",
        stepId: selectedStepId,
        stepIndex: -1,
        status: "completed",
      } satisfies AmsIncidentJourneyStep;
    }
    return defaultSelectableStep;
  }, [orderedSteps, selectedStepId, defaultSelectableStep]);

  useEffect(() => {
    checkAndUpdateStatusRef.current = checkAndUpdateStatus;
  }, [checkAndUpdateStatus]);

  useEffect(() => {
    stepStatusesRef.current = stepStatuses;
  }, [stepStatuses]);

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

  // Focus the step specified by initialSelectedStepId (e.g. from a notification).
  // Applies whenever a new, different stepId arrives (supports re-focus on the
  // same already-open tab when a second notification comes in).
  // Strategy:
  //   1. If found in orderedSteps and selectable → select via canonical key.
  //   2. If found but not yet selectable → set the ID anyway; selectedStep's
  //      synthetic-step fallback will call the viz API once it is ready.
  //   3. If not found in orderedSteps at all but is a valid UUID → set the ID
  //      directly; the synthetic-step fallback handles the viz API call.
  useEffect(() => {
    if (!initialSelectedStepId) return;
    const normalized = initialSelectedStepId.trim();
    if (!normalized || !UUID_REGEX.test(normalized)) return;
    // Skip duplicate IDs.
    if (lastAppliedInitialStepIdRef.current === normalized) return;
    // Wait for step statuses.
    if (orderedSteps.length === 0) return;

    lastAppliedInitialStepIdRef.current = normalized;
    // Keep auto-jump enabled for notification focus.

    // Prefer a real step match.
    const target = orderedSteps.find(
      (step) => step.stepId === normalized || step.id === normalized,
    );
    // Clear cached viz before refetch.
    visualizationCacheRef.current.delete(normalized);
    if (target) {
      visualizationCacheRef.current.delete(getStepSelectionKey(target));
      setSelectedStepId(getStepSelectionKey(target));
    } else {
      // Use the raw UUID if no step matches.
      setSelectedStepId(normalized);
    }
  }, [initialSelectedStepId, orderedSteps]);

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
                (v) =>
                  normalizeVisualizationType(v.visualization_type) ===
                  "markdown",
              ) ?? null;
            const scViz =
              vizList.find(
                (v) =>
                  normalizeVisualizationType(v.visualization_type) ===
                  "source-code",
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
              error instanceof Error
                ? error.message
                : "Failed to load visualization";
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
          error instanceof Error
            ? error.message
            : "Failed to load visualization";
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
    getAllVisualizationsByStepIdRef.current = getAllVisualizationsByStepId;
  }, [getAllVisualizationsByStepId]);

  // Auto-select and fetch viz when a step transitions to completed (or
  // errored) in real-time. We deliberately do NOT auto-jump to in_progress
  // steps — the sidebar already highlights the running step, and we want the
  // main pane to keep showing the most recently completed step's content
  // (rather than a "Step in progress" placeholder) while the next step runs.
  useEffect(() => {
    const prev = prevStepStatusesRef.current;
    prevStepStatusesRef.current = stepStatuses ?? undefined;
    if (!stepStatuses) return;

    if (prev) {
      const newlyCompleted = stepStatuses.filter((curr) => {
        const prevStep = prev.find((p) => p.step_index === curr.step_index);
        const currVisual = toPreviewStepStatus(curr.status);
        const prevVisual = prevStep
          ? toPreviewStepStatus(prevStep.status)
          : "default";
        return (
          (currVisual === "completed" || currVisual === "error") &&
          prevVisual !== "completed" &&
          prevVisual !== "error"
        );
      });

      if (newlyCompleted.length > 0 && !userHasManuallySelectedRef.current) {
        // Pick the highest-index step among those that just completed.
        const target = newlyCompleted.reduce((a, b) =>
          a.step_index > b.step_index ? a : b,
        );
        const stepId = String(target.step_uuid ?? target.step_id ?? "").trim();
        if (stepId) {
          // Evict the cache so we always fetch a fresh visualization.
          visualizationCacheRef.current.delete(stepId);
          setSelectedStepId(stepId);
        }
      }
    }

    // Once the journey is no longer running, reset the manual-selection guard
    // so the next run can auto-navigate normally.
    const hasInProgress = stepStatuses.some(
      (curr) => toPreviewStepStatus(curr.status) === "in_progress",
    );
    if (!hasInProgress) {
      userHasManuallySelectedRef.current = false;
    }
  }, [stepStatuses]);

  useEffect(() => {
    setStepStatuses((prev) =>
      mergeStepStatusesForRealtimePersistence(prev, initialStepStatuses),
    );
  }, [initialStepStatuses]);

  // Capture the most recent activity message from the live stream so we can
  // surface it (with a spinner) while the journey is still being prepared and
  // no steps have arrived yet. Scoped to this incident's chat session to avoid
  // cross-incident leakage.
  useEffect(() => {
    const handleSystemEvent = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail !== "object") return;

      const eventChatSessionId =
        typeof detail.chatSessionId === "string"
          ? detail.chatSessionId.trim()
          : "";
      if (
        chatSessionId &&
        eventChatSessionId &&
        eventChatSessionId !== chatSessionId
      ) {
        return;
      }

      const message =
        typeof detail.message === "string" ? detail.message.trim() : "";
      if (message.length === 0) return;

      setJourneyPrepMessage(message);
    };

    window.addEventListener("llm-system-event", handleSystemEvent);
    return () => {
      window.removeEventListener("llm-system-event", handleSystemEvent);
    };
  }, [chatSessionId]);

  // One-time on-mount status check per chatSessionId. Catches steps that
  // completed while the component was unmounted. Does NOT re-run when
  // stepStatuses changes — SSE keeps statuses up-to-date in real-time.
  useEffect(() => {
    if (!chatSessionId || mountCheckDoneRef.current === chatSessionId) return;
    mountCheckDoneRef.current = chatSessionId;

    const currentStatuses = stepStatusesRef.current;
    const hasInProgressSteps = (currentStatuses ?? []).some(
      (s) => s.status === "in_progress" || s.status === "not_started",
    );
    if (!hasInProgressSteps) return;

    const checkStatus = async () => {
      const result = await checkAndUpdateStatusRef.current(currentStatuses);
      if (result.error) {
        console.warn("Status check error:", result.error);
      } else if (
        Array.isArray(result.freshStatuses) &&
        result.freshStatuses.length > 0
      ) {
        setStepStatuses((prev) =>
          mergeStepStatusesForRealtimePersistence(prev, result.freshStatuses),
        );
      }
    };

    void checkStatus();
  }, [chatSessionId]);

  const visualizationContent = useMemo(
    () => getVisualizationContent(selectedVisualization),
    [selectedVisualization],
  );
  // Only convert JSON to markdown for "Generate Fix Plan" step.
  // For all other steps and content types (plain markdown, raw strings) render as-is.
  const visualizationContentForRender = useMemo(() => {
    const titleLower = (selectedStep?.title ?? "").toLowerCase();
    if (
      !titleLower.includes("analyze repository") &&
      !titleLower.includes("generate fix plan")
    ) {
      return visualizationContent;
    }
    return (
      tryConvertJsonToMarkdown(visualizationContent) ?? visualizationContent
    );
  }, [selectedStep?.title, visualizationContent]);
  const pullRequestInfo = useMemo(
    () => getPullRequestInfoFromVisualization(selectedVisualization),
    [selectedVisualization],
  );
  const pullRequestCompareFiles = useMemo(
    () => getPullRequestCompareFilesFromVisualization(selectedVisualization),
    [selectedVisualization],
  );
  const pullRequestRepoInfo = useMemo(
    () => parseGitHubRepoInfoFromPullRequestUrl(pullRequestInfo?.url),
    [pullRequestInfo?.url],
  );

  const selectedStepStatus = selectedStep
    ? toPreviewStepStatus(selectedStep.status)
    : "default";

  useEffect(() => {
    setIsPrDiffOpen(false);
    setIsPrDiffFullscreen(false);
  }, [selectedStep?.id]);

  useEffect(() => {
    if (!isPrDiffFullscreen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsPrDiffFullscreen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isPrDiffFullscreen]);

  const handleStepClick = async (step: AmsIncidentJourneyStep) => {
    const selectionKey = getStepSelectionKey(step);
    userHasManuallySelectedRef.current = true;
    setSelectedStepId(selectionKey);
    const statusNorm = toPreviewStepStatus(step.status);
    if (statusNorm === "default" && chatSessionId && stepStatuses) {
      const statusResult = await checkAndUpdateStatus(stepStatuses);
      if (
        Array.isArray(statusResult.freshStatuses) &&
        statusResult.freshStatuses.length > 0
      ) {
        setStepStatuses((prev) =>
          mergeStepStatusesForRealtimePersistence(
            prev,
            statusResult.freshStatuses,
          ),
        );
      }
      if (journeyId) {
        try {
          await backfillCompletedSteps(journeyId);
        } catch (_e) {
          // ignore errors
        }
      }
      const idx = orderedSteps.findIndex(
        (s) => getStepSelectionKey(s) === selectionKey,
      );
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

  // While the journey hasn't been created yet (no journey_id) OR the journey
  // exists but its steps haven't hydrated yet, show a single full-width
  // centered loader with the latest streaming activity message. Switching to
  // the standard two-pane sidebar + main layout only once we actually have
  // steps to render avoids the "two loaders side-by-side" transient state.
  const isJourneyReady = Boolean(
    typeof journeyId === "string" && journeyId.trim().length > 0,
  );
  const hasSteps = orderedSteps.length > 0;

  if (!isJourneyReady || !hasSteps) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center overflow-hidden px-6 py-8">
        <div className="flex flex-col items-center justify-center gap-5">
          <div
            className="relative rounded-full animate-spin"
            style={{
              width: 52,
              height: 52,
              background:
                "conic-gradient(from 0deg, #46AFB8 0deg, #D9A439 180deg, transparent 360deg)",
            }}
          >
            <div
              className="absolute rounded-full bg-white"
              style={{ top: 5, left: 5, right: 5, bottom: 5 }}
            />
          </div>
          <span
            className="text-sm font-normal text-center"
            style={{ color: "#74777A", letterSpacing: "0.01em" }}
          >
            {journeyPrepMessage || "Preparing journey..."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <aside className="w-[280px] shrink-0 border-r border-border-light py-2">
        <ul>
          {orderedSteps.map((step) => {
            const isActive = selectedStep?.id === step.id;
            const visualStatus = toPreviewStepStatus(step.status);
            const shouldHighlightOuter =
              isActive || visualStatus === "in_progress";
            const isPending = visualStatus === "default";
            const selectable = isStepSelectable(step.status);
            const dotColor = getStepDotColor(step.status);
            const selectionKey = getStepSelectionKey(step);
            return (
              <li key={selectionKey}>
                <button
                  type="button"
                  onClick={() => handleStepClick(step)}
                  className={`flex w-full items-center gap-4 rounded-md px-0 py-2 text-left transition-colors
                    ${selectable ? "hover:text-text-primary" : ""}
                    ${isPending ? "opacity-60" : ""}
                  `}
                >
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: shouldHighlightOuter
                        ? `color-mix(in srgb, ${dotColor} 20%, transparent)`
                        : "transparent",
                    }}
                    aria-hidden
                  >
                    <span
                      className="h-2 w-2 rounded-full border"
                      style={{
                        backgroundColor:
                          visualStatus === "default"
                            ? "var(--color-text-tertiary)"
                            : dotColor,
                        borderColor:
                          visualStatus === "default"
                            ? "var(--color-border-default)"
                            : dotColor,
                        boxShadow: isActive ? dotColor : "none",
                      }}
                    />
                  </span>
                  <span
                    className={`text-[14px] leading-6 ${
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
        </ul>
      </aside>

      <main className="min-w-0 flex-1 overflow-auto p-5">
        {/* Non-selectable step selected (pending or in-progress): show the
            same conic-gradient loader used elsewhere with the latest live
            stream message, instead of a clock-icon placeholder. */}
        {selectedStep && !isStepSelectable(selectedStep.status) ? (
          <div className="flex h-full items-center justify-center">
            <div className="flex flex-col items-center justify-center gap-5">
              <div
                className="relative rounded-full animate-spin"
                style={{
                  width: 52,
                  height: 52,
                  background:
                    "conic-gradient(from 0deg, #46AFB8 0deg, #D9A439 180deg, transparent 360deg)",
                }}
              >
                <div
                  className="absolute rounded-full bg-white"
                  style={{ top: 5, left: 5, right: 5, bottom: 5 }}
                />
              </div>
              <span
                className="text-sm font-normal text-center"
                style={{ color: "#74777A", letterSpacing: "0.01em" }}
              >
                {journeyPrepMessage ||
                  (selectedStepStatus === "in_progress"
                    ? "This step is currently executing..."
                    : "Waiting for this step to start...")}
              </span>
            </div>
          </div>
        ) : isVisualizationLoading ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-center text-text-secondary">
              Loading visualization…
            </p>
          </div>
        ) : visualizationError ? (
          <div
            className="flex h-full flex-col items-center justify-center rounded-xl border-2 p-8"
            style={{
              borderColor: "var(--color-danger)",
              backgroundColor:
                "color-mix(in slab, var(--color-danger) 5%, transparent)",
            }}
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
            <h3
              className="mb-2 text-lg font-semibold"
              style={{ color: "var(--color-danger)" }}
            >
              Unable to load visualization
            </h3>
            <p className="mb-4 text-center text-sm text-text-secondary">
              {visualizationError}
            </p>
            <p className="text-xs text-text-tertiary">
              Please try selecting another step or refresh the page.
            </p>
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
            <h3 className="mb-2 text-lg font-semibold text-text-secondary">
              No visualization available
            </h3>
            <p className="text-center text-sm text-text-secondary">
              This step does not have a visualization yet.
            </p>
          </div>
        ) : selectedVisualization &&
          normalizeVisualizationType(
            selectedVisualization.visualization_type,
          ) === "amsticketdetails" ? (
          <>
            <AmsTicketDetails
              payload={selectedVisualization.data as AmsTicketDetailsPayload}
            />
          </>
        ) : pullRequestInfo ? (
          <>
            {!isPrDiffOpen ? (
              <section className="rounded-md border border-border-light bg-bg-white px-4 py-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-base font-semibold text-text-primary">
                    Pull Request Ready
                  </h3>
                  <div className="flex items-center gap-2">
                    {pullRequestInfo.url ? (
                      <button
                        type="button"
                        onClick={() =>
                          window.open(
                            pullRequestInfo.url,
                            "_blank",
                            "noopener,noreferrer",
                          )
                        }
                        className="rounded-md bg-brand-teal px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                      >
                        Open Pull Request
                      </button>
                    ) : null}
                    {pullRequestRepoInfo && pullRequestInfo.branch ? (
                      <button
                        type="button"
                        onClick={() => setIsPrDiffOpen(true)}
                        className="rounded-md border border-border-light px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-bg-muted"
                      >
                        Open Diff For PR
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mb-4 space-y-2 text-sm text-text-secondary">
                  {pullRequestInfo.title ? (
                    <p>
                      <span className="font-medium text-text-primary">
                        Title:
                      </span>{" "}
                      {pullRequestInfo.title}
                    </p>
                  ) : null}
                  {pullRequestInfo.number != null ? (
                    <p>
                      <span className="font-medium text-text-primary">
                        PR Number:
                      </span>{" "}
                      #{pullRequestInfo.number}
                    </p>
                  ) : null}
                  {pullRequestInfo.branch ? (
                    <p>
                      <span className="font-medium text-text-primary">
                        Branch:
                      </span>{" "}
                      {pullRequestInfo.branch}
                    </p>
                  ) : null}
                  {pullRequestInfo.base_branch ? (
                    <p>
                      <span className="font-medium text-text-primary">
                        Base Branch:
                      </span>{" "}
                      {pullRequestInfo.base_branch}
                    </p>
                  ) : null}
                </div>

                {visualizationContent.trim().length > 0 ? (
                  <div className="markdown-body ams-step-preview-markdown min-w-0 overflow-auto text-sm">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      rehypePlugins={[rehypeSanitize, rehypeSlug]}
                    >
                      {visualizationContent}
                    </ReactMarkdown>
                  </div>
                ) : null}
              </section>
            ) : pullRequestRepoInfo && pullRequestInfo.branch ? (
              <section className="rounded-md border border-border-light bg-bg-white p-3">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-base font-semibold text-text-primary">
                    Diff Editor
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPrDiffFullscreen(true)}
                      className="rounded-md border border-border-light px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-bg-muted"
                    >
                      Maximize
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPrDiffOpen(false)}
                      className="rounded-md border border-border-light px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-bg-muted"
                    >
                      Back To Summary
                    </button>
                  </div>
                </div>

                <div className="h-[72vh] min-h-[420px] overflow-hidden rounded-md border border-border-light">
                  <CommitDiffViewer
                    key={`${pullRequestRepoInfo.owner}/${pullRequestRepoInfo.repo}:${pullRequestInfo.base_branch ?? ""}->${pullRequestInfo.branch}`}
                    repoOwner={pullRequestRepoInfo.owner}
                    repoName={pullRequestRepoInfo.repo}
                    branchName={pullRequestInfo.branch}
                    baseBranchName={pullRequestInfo.base_branch}
                    compareFiles={pullRequestCompareFiles}
                    stepId={
                      typeof selectedVisualization?.step_id === "string"
                        ? selectedVisualization.step_id
                        : undefined
                    }
                    journeyId={
                      typeof selectedVisualization?.journey_id === "string"
                        ? selectedVisualization.journey_id
                        : undefined
                    }
                  />
                </div>

                {isPrDiffFullscreen && typeof document !== "undefined"
                  ? createPortal(
                      <div className="fixed inset-0 z-[2147483646] bg-black/45 p-4">
                        <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border-light bg-bg-white shadow-2xl">
                          <div className="flex shrink-0 items-center justify-between border-b border-border-light px-4 py-3">
                            <h3 className="text-base font-semibold text-text-primary">
                              Diff Editor
                            </h3>
                            <button
                              type="button"
                              onClick={() => setIsPrDiffFullscreen(false)}
                              className="rounded-md border border-border-light px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-bg-muted"
                            >
                              Minimize
                            </button>
                          </div>
                          <div className="flex-1 min-h-0 p-3">
                            <div className="h-full overflow-hidden rounded-md border border-border-light">
                              <CommitDiffViewer
                                key={`fullscreen:${pullRequestRepoInfo.owner}/${pullRequestRepoInfo.repo}:${pullRequestInfo.base_branch ?? ""}->${pullRequestInfo.branch}`}
                                repoOwner={pullRequestRepoInfo.owner}
                                repoName={pullRequestRepoInfo.repo}
                                branchName={pullRequestInfo.branch}
                                baseBranchName={pullRequestInfo.base_branch}
                                compareFiles={pullRequestCompareFiles}
                                stepId={
                                  typeof selectedVisualization?.step_id ===
                                  "string"
                                    ? selectedVisualization.step_id
                                    : undefined
                                }
                                journeyId={
                                  typeof selectedVisualization?.journey_id ===
                                  "string"
                                    ? selectedVisualization.journey_id
                                    : undefined
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </div>,
                      document.body,
                    )
                  : null}
              </section>
            ) : (
              <div className="rounded-md border border-border-light bg-bg-muted p-3 text-sm text-text-secondary">
                Unable to render inline diff viewer because repository or branch
                info is missing in pull request metadata.
              </div>
            )}
          </>
        ) : visualizationContent.trim().length > 0 ? (
          <>
            {/* Incident context header */}
            {/* <section className="mb-6 rounded-xl border border-border-light bg-bg-white px-6 py-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-tertiary">
                Status
              </p>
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
            </section> */}

            {/* Visualization output rendered with ReactMarkdown (B flow only) */}
            <section className="rounded-md border border-border-light bg-bg-white px-4 py-5">
              <div className="markdown-body ams-step-preview-markdown min-w-0 overflow-auto text-sm">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeSanitize, rehypeSlug]}
                >
                  {visualizationContentForRender}
                </ReactMarkdown>
              </div>
            </section>
          </>
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="flex flex-col items-center justify-center gap-5">
              <div
                className="relative rounded-full animate-spin"
                style={{
                  width: 52,
                  height: 52,
                  background:
                    "conic-gradient(from 0deg, #46AFB8 0deg, #D9A439 180deg, transparent 360deg)",
                }}
              >
                <div
                  className="absolute rounded-full bg-white"
                  style={{ top: 5, left: 5, right: 5, bottom: 5 }}
                />
              </div>
              <span
                className="text-sm font-normal text-center"
                style={{ color: "#74777A", letterSpacing: "0.01em" }}
              >
                {journeyPrepMessage ||
                  "Waiting for the first step to complete..."}
              </span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AmsAskAiStepOnlyPreview;
