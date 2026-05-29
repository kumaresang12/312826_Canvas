import "github-markdown-css/github-markdown.css";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

import type {
  CollabStepAccessFromApi,
  VisualizationApiResponse,
} from "../api/session-api";
import { useTheme } from "../contexts/ThemeProvider";
import {
  useCanEditVisualization,
  useGetAllVisualizationsByStepId,
  type PublishedCodeSource,
} from "../api/session-api";
import {
  useRightPanel,
  useStepProgress,
  useStepProgressStore,
  useStrategyFlowStore,
  useTabContentStore,
} from "../stores";
import { useEntitySyncStore } from "../stores/useEntitySyncStore";
import AppTooltip from "./AppTooltip";
import CollaborativeMonacoEditor from "./collaboration/CollaborativeMonacoEditor";
import InviteTeamDropdown from "./InviteTeamDropdown";
import MermaidDiagram from "./markdown/MermaidDiagram";
import "../styles/FullScreenMarkdownPreview.scss";
import { splitMarkdownByMermaid } from "../utils/mermaidMarkdown";
import type {
  StrategyFlowPhase,
  StrategyFlowStep,
} from "../utils/journeyFlowTypes";
import { isUuid } from "../utils/journeyFlowTypes";

interface Heading {
  id: string;
  text: string;
  level: number;
}

type StepStatus = "completed" | "in_progress" | "error" | "default";
type StepCollaborator = {
  user_id?: string;
  name?: string;
  collab_status?: string;
  [key: string]: unknown;
};

type VisualizationEditMode = "collab" | "non-collab" | null;

interface PublishedCodeLaunchRequest {
  source: PublishedCodeSource;
  folderPath?: string;
  repoId?: string;
  ref?: string;
  /** step_id for backend PAT resolution (GitHub reverse-engineering) */
  stepId?: string;
  appUrl?: string;
  phaseTitle: string;
  stepTitle: string;
}

interface AppUrlLaunchRequest {
  appUrl: string;
}

const POLLINATIONS_MAX_RETRIES = 3;
// Wait up to 80s per fetch attempt for Pollinations image generation.
const POLLINATIONS_PRECHECK_TIMEOUT_MS = 80000;
// Small gap between Pollinations retries; the main wait is timeout per attempt.
const POLLINATIONS_RETRY_DELAY_MS = 200;
const MAX_RENDER_RECHECKS = 1;
const IMAGE_FETCH_START_DELAY_MS = 80;

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 500;
const DEFAULT_PRECHECK_TIMEOUT_MS = 5000;

const inFlightVisualizationFetchKeys = new Set<string>();
const canEditPermissionCache = new Map<string, boolean>();
const canManagePermissionCache = new Map<string, boolean>();
const canEditModeCache = new Map<string, VisualizationEditMode>();
const canEditCollaboratorsCache = new Map<string, StepCollaborator[]>();
const canEditPermissionRequests = new Map<
  string,
  Promise<{
    canEdit: boolean;
    canManage: boolean;
    editMode: VisualizationEditMode;
    collaborators: StepCollaborator[];
  }>
>();

function isCollabStepAccessible(status: string | null | undefined): boolean {
  if (typeof status !== "string" || status.trim().length === 0) {
    return true;
  }
  const normalizedStatus = status.trim().toLowerCase();
  return normalizedStatus === "accepted" || normalizedStatus === "invited";
}

function getMarkdownFromPreviewResponse(
  response: VisualizationApiResponse | null | undefined,
): string {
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
}

function buildPublishedCodeLaunchRequest(
  response: VisualizationApiResponse | null | undefined,
  phaseTitle: string,
  stepTitle: string,
): PublishedCodeLaunchRequest | null {
  if (!response || response.visualization_type !== "source-code") return null;

  const data = response.data as Record<string, unknown> | undefined;
  const gitlabEnabled = Boolean(data?.gitlab_enabled);
  const githubEnabled = Boolean(data?.github_enabled);

  // ── GitHub (reverse engineering) ──────────────────────────────────────────
  if (githubEnabled) {
    const repoId =
      data?.github_project_id != null &&
      String(data.github_project_id).trim().length > 0
        ? String(data.github_project_id).trim()
        : undefined;
    const ref =
      typeof data?.github_branch === "string" &&
      data.github_branch.trim().length > 0
        ? data.github_branch.trim()
        : undefined;
    const stepId =
      typeof response.step_id === "string" && response.step_id.trim().length > 0
        ? response.step_id.trim()
        : undefined;

    if (!repoId || !ref || !stepId) return null;

    return {
      source: "github",
      repoId,
      ref,
      stepId,
      phaseTitle: phaseTitle.trim() || "Phase",
      stepTitle: stepTitle.trim() || "Step",
    };
  }

  // ── GitLab ─────────────────────────────────────────────────────────────────
  if (gitlabEnabled) {
    const repoId =
      data?.gitlab_project_id != null &&
      String(data.gitlab_project_id).trim().length > 0
        ? String(data.gitlab_project_id).trim()
        : undefined;
    const ref =
      typeof data?.gitlab_branch === "string" &&
      data.gitlab_branch.trim().length > 0
        ? data.gitlab_branch.trim()
        : undefined;
    // step_id lets the backend resolve the stored PAT for private repos
    const stepId =
      typeof response.step_id === "string" && response.step_id.trim().length > 0
        ? response.step_id.trim()
        : undefined;

    if (!repoId || !ref) return null;

    return {
      source: "gitlab",
      repoId,
      ref,
      stepId,
      phaseTitle: phaseTitle.trim() || "Phase",
      stepTitle: stepTitle.trim() || "Step",
    };
  }

  // ── Minio (forward engineering, no external repo) ─────────────────────────
  const journeyId =
    typeof response.journey_id === "string" &&
    response.journey_id.trim().length > 0
      ? response.journey_id.trim()
      : "";
  const folderPath = journeyId ? `source-code/${journeyId}` : undefined;

  if (!folderPath) return null;

  return {
    source: "minio",
    folderPath,
    phaseTitle: phaseTitle.trim() || "Phase",
    stepTitle: stepTitle.trim() || "Step",
  };
}

function normalizeVisualizationType(value: unknown): string {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/_/g, "-")
    : "";
}

function buildAppUrlLaunchRequest(
  response: VisualizationApiResponse | null | undefined,
): AppUrlLaunchRequest | null {
  if (
    !response ||
    normalizeVisualizationType(response.visualization_type) !== "app-url"
  )
    return null;

  const data = response.data as Record<string, unknown> | undefined;
  const healthCheck = String(data?.health_check ?? "")
    .trim()
    .toLowerCase();
  const appUrl = typeof data?.app_url === "string" ? data.app_url.trim() : "";

  if (healthCheck !== "passed" || appUrl.length === 0) return null;

  return { appUrl };
}

function extractImageUrlFromJsonBlob(blob: unknown): string {
  if (typeof blob !== "string" || blob.trim().length === 0) return "";

  try {
    const parsed = JSON.parse(blob) as Record<string, unknown>;
    const parsedImageUrl = parsed?.image_url;
    if (
      typeof parsedImageUrl === "string" &&
      parsedImageUrl.trim().length > 0
    ) {
      return parsedImageUrl.trim();
    }
  } catch {
    // Ignore JSON parse errors in output blobs.
  }

  return "";
}

function getImageUrlCandidatesFromPreviewResponse(
  response: VisualizationApiResponse | null | undefined,
): string[] {
  if (!response || typeof response !== "object") return [];

  const data = response.data as Record<string, unknown> | undefined;
  const raw = response.raw_output as Record<string, unknown> | undefined;
  const result = raw?.result as Record<string, unknown> | undefined;
  const resultMetadata = result?.metadata as
    | Record<string, unknown>
    | undefined;
  const metadata = raw?.metadata as Record<string, unknown> | undefined;

  const candidates = [
    extractImageUrlFromJsonBlob(raw?.output),
    extractImageUrlFromJsonBlob(raw?.step_output),
    extractImageUrlFromJsonBlob(result?.output),
    typeof data?.image_url === "string" ? data.image_url : "",
    typeof raw?.image_url === "string" ? raw.image_url : "",
    typeof result?.image_url === "string" ? result.image_url : "",
    typeof resultMetadata?.image_url === "string"
      ? resultMetadata.image_url
      : "",
    typeof metadata?.image_url === "string" ? metadata.image_url : "",
  ];

  const normalized = candidates
    .map((url) => normalizeImageUrl(url))
    .filter((url): url is string => Boolean(url));

  return Array.from(new Set(normalized));
}

function normalizeImageUrl(url: string): string {
  const trimmed = url.trim();
  const unwrapped =
    trimmed.startsWith("<") && trimmed.endsWith(">")
      ? trimmed.slice(1, -1).trim()
      : trimmed;

  if (!unwrapped) return "";

  // Repair malformed percent sequences before URI normalization.
  const percentSanitized = unwrapped.replace(/%(?![0-9a-fA-F]{2})/g, "%25");

  let normalized = percentSanitized;
  try {
    normalized = new URL(percentSanitized).toString();
  } catch {
    normalized = encodeURI(percentSanitized);
  }

  // RFC3986-safe normalization to avoid markdown/browser-unsafe chars.
  return normalized.replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function stripLeadingMarkdownImage(markdown: string): string {
  if (!markdown || markdown.trim().length === 0) return markdown;

  const leadingImagePattern =
    /^\s*(?:!\[[^\]]*\]\(<[^>\n]+>\)|!\[[^\]]*\]\([^)\n]+\)|<img[^>]*>)\s*(?:\r?\n){0,2}/i;

  return markdown.replace(leadingImagePattern, "");
}

function canLoadImage(url: string, timeoutMs = 5000): Promise<boolean> {
  if (!url) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    const image = new Image();
    let settled = false;

    const finalize = (result: boolean) => {
      if (settled) return;
      settled = true;
      image.onload = null;
      image.onerror = null;
      window.clearTimeout(timeoutId);
      resolve(result);
    };

    const timeoutId = window.setTimeout(() => finalize(false), timeoutMs);

    image.onload = () => finalize(true);
    image.onerror = () => finalize(false);
    image.src = url;
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function isPollinationsPromptUrl(url: string): boolean {
  return /^https?:\/\/image\.pollinations\.ai\/prompt\//i.test(url);
}

function isPollinationsDirectUrl(url: string): boolean {
  return /^https?:\/\/gen\.pollinations\.ai\/image\//i.test(url);
}

function buildPollinationsDirectUrl(url: string): string {
  const isPromptUrl = isPollinationsPromptUrl(url);
  const isDirectUrl = isPollinationsDirectUrl(url);

  if (!isPromptUrl && !isDirectUrl) return "";

  const rewritten = isPromptUrl
    ? url.replace(
        /^https?:\/\/image\.pollinations\.ai\/prompt\//i,
        "https://gen.pollinations.ai/image/",
      )
    : url;

  try {
    const parsed = new URL(rewritten);
    parsed.searchParams.set("model", "flux");
    parsed.searchParams.set("nologo", "true");
    parsed.searchParams.set("key", "pk_XpQUSke7ViVshrLo");
    return normalizeImageUrl(parsed.toString());
  } catch {
    const sep = rewritten.includes("?") ? "&" : "?";
    return normalizeImageUrl(
      `${rewritten}${sep}model=flux&nologo=true&key=pk_XpQUSke7ViVshrLo`,
    );
  }
}

function getPrecheckUrlsForImageCandidate(url: string): string[] {
  const normalizedCandidate = normalizeImageUrl(url);
  if (!normalizedCandidate) return [];

  if (
    !isPollinationsPromptUrl(normalizedCandidate) &&
    !isPollinationsDirectUrl(normalizedCandidate)
  ) {
    return [normalizedCandidate];
  }

  const directUrl = buildPollinationsDirectUrl(normalizedCandidate);
  if (!directUrl) {
    return [normalizedCandidate];
  }

  // Prefer rewritten direct URL, but keep original as bounded fallback.
  const candidates: string[] = [directUrl];
  if (normalizedCandidate !== directUrl) {
    candidates.push(normalizedCandidate);
  }
  return candidates;
}

interface ImageRetryConfig {
  maxRetries: number;
  retryDelayMs: number;
  timeoutMs: number;
  appendRetryToken: boolean;
}

function getRetryConfigForUrl(
  url: string,
  maxRetriesOverride?: number,
): ImageRetryConfig {
  if (isPollinationsDirectUrl(url) || isPollinationsPromptUrl(url)) {
    return {
      maxRetries: maxRetriesOverride ?? POLLINATIONS_MAX_RETRIES,
      retryDelayMs: POLLINATIONS_RETRY_DELAY_MS,
      timeoutMs: POLLINATIONS_PRECHECK_TIMEOUT_MS,
      appendRetryToken: isPollinationsDirectUrl(url),
    };
  }

  return {
    maxRetries: maxRetriesOverride ?? DEFAULT_MAX_RETRIES,
    retryDelayMs: DEFAULT_RETRY_DELAY_MS,
    timeoutMs: DEFAULT_PRECHECK_TIMEOUT_MS,
    appendRetryToken: false,
  };
}

function appendRetryToken(url: string, attempt: number): string {
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}poll_retry=${attempt}_${Date.now()}`;
}

async function canLoadImageWithRetry(
  url: string,
  retryConfig: ImageRetryConfig,
  shouldCancel: () => boolean,
): Promise<string> {
  if (shouldCancel()) return "";
  // Small initial debounce before first URL hit after image_url is resolved.
  await sleep(IMAGE_FETCH_START_DELAY_MS);

  for (let attempt = 1; attempt <= retryConfig.maxRetries; attempt += 1) {
    if (shouldCancel()) return "";

    const urlToLoad = retryConfig.appendRetryToken
      ? appendRetryToken(url, attempt)
      : url;
    const isLoadable = await canLoadImage(urlToLoad, retryConfig.timeoutMs);

    if (shouldCancel()) return "";
    if (isLoadable) {
      return urlToLoad;
    }

    if (attempt < retryConfig.maxRetries) {
      await sleep(retryConfig.retryDelayMs);
    }
  }

  return "";
}

function resolveStepUuid(
  step: StrategyFlowStep,
  stepUuidByStepKey: Record<string, string>,
): string | null {
  if (step.stepUuid) return step.stepUuid;
  const rawStepUuid = (step as unknown as { step_uuid?: unknown }).step_uuid;
  if (typeof rawStepUuid === "string" && rawStepUuid.trim().length > 0)
    return rawStepUuid.trim();
  if (isUuid(step.id)) return step.id;
  const index =
    (step as unknown as { stepIndex?: number }).stepIndex ?? step.order;
  if (index != null) {
    const key = `step-${index}`;
    return stepUuidByStepKey[key] ?? null;
  }
  return null;
}

function getStepStatus(
  step: StrategyFlowStep,
  completedSteps: string[],
  startedSteps: string[],
  currentStepId: string | null,
  stepUuidByStepKey: Record<string, string>,
  stepKeyByStepId?: Map<string, string>,
): StepStatus {
  // Check live execution state first — this reflects actual runtime progress
  // and must take precedence over the static step.status from the document
  // (which is set at journey-generation time and does not update during execution).
  const explicitStepIndex = (step as unknown as { stepIndex?: number })
    .stepIndex;
  const key =
    stepKeyByStepId?.get(step.id) ??
    (explicitStepIndex != null ? `step-${explicitStepIndex}` : null);
  if (key) {
    if (completedSteps.includes(key) || completedSteps.includes(step.id))
      return "completed";
    if (startedSteps.includes(key) || startedSteps.includes(step.id))
      return "in_progress";
  }

  const uuid = resolveStepUuid(step, stepUuidByStepKey);
  if (uuid) {
    if (completedSteps.includes(uuid)) return "completed";
    if (startedSteps.includes(uuid) || uuid === currentStepId)
      return "in_progress";
  }

  if (step.id === currentStepId) return "in_progress";

  return "default";
}

function findStepByIdentifier(
  steps: StrategyFlowStep[],
  identifier: string | null | undefined,
): StrategyFlowStep | null {
  if (!identifier) return null;
  return (
    steps.find(
      (step) => step.id === identifier || step.stepUuid === identifier,
    ) ?? null
  );
}

function getPhaseStepsInHierarchyOrder(
  phase: StrategyFlowPhase,
  fallbackSteps: StrategyFlowStep[],
): StrategyFlowStep[] {
  const hierarchicalSubPhases = (
    phase as StrategyFlowPhase & {
      subPhases?: Array<{
        order?: number;
        steps?: StrategyFlowStep[];
      }>;
    }
  ).subPhases;

  if (
    !Array.isArray(hierarchicalSubPhases) ||
    hierarchicalSubPhases.length === 0
  ) {
    return [...fallbackSteps].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  const hierarchicalSteps = hierarchicalSubPhases
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .flatMap((subPhase) =>
      (subPhase.steps ?? [])
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    );

  // Some payloads expose subPhases but keep steps only in the flat fallback list.
  // Preserve existing behavior by falling back instead of returning an empty phase.
  if (hierarchicalSteps.length === 0) {
    return [...fallbackSteps].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  return hierarchicalSteps;
}

function getAllStepsInHierarchyOrder(
  phases: StrategyFlowPhase[],
  fallbackSteps: StrategyFlowStep[],
): StrategyFlowStep[] {
  const stepsByPhaseId = new Map<string, StrategyFlowStep[]>();

  for (const step of fallbackSteps) {
    const existing = stepsByPhaseId.get(step.phaseId) ?? [];
    existing.push(step);
    stepsByPhaseId.set(step.phaseId, existing);
  }

  return phases
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .flatMap((phase) =>
      getPhaseStepsInHierarchyOrder(phase, stepsByPhaseId.get(phase.id) ?? []),
    );
}

const WarningIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 18 18"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden
  >
    <g clipPath="url(#clip0_fmp_warn)">
      <path
        d="M9 6.00006L9 9.00006M9 12.0001L8.9925 12.0001M15.75 12.044L15.75 5.95614C15.75 5.69916 15.75 5.57067 15.7121 5.45607C15.6786 5.35469 15.6239 5.26163 15.5515 5.18311C15.4697 5.09436 15.3574 5.03196 15.1328 4.90715L9.58277 1.82382C9.37007 1.70565 9.26372 1.64657 9.15109 1.62341C9.05141 1.6029 8.9486 1.6029 8.84891 1.62341C8.73629 1.64657 8.62993 1.70565 8.41723 1.82382L2.86723 4.90715C2.64259 5.03196 2.53027 5.09436 2.44848 5.18311C2.37612 5.26163 2.32136 5.35469 2.28786 5.45607C2.25 5.57067 2.25 5.69916 2.25 5.95614L2.25 12.044C2.25 12.301 2.25 12.4294 2.28786 12.544C2.32136 12.6454 2.37612 12.7385 2.44848 12.817C2.53027 12.9058 2.64259 12.9682 2.86723 13.093L8.41723 16.1763C8.62993 16.2945 8.73628 16.3535 8.84891 16.3767C8.9486 16.3972 9.05141 16.3972 9.15109 16.3767C9.26372 16.3535 9.37007 16.2945 9.58277 16.1763L15.1328 13.093C15.3574 12.9682 15.4697 12.9058 15.5515 12.817C15.6239 12.7385 15.6786 12.6454 15.7121 12.544C15.75 12.4294 15.75 12.301 15.75 12.044Z"
        stroke="var(--color-reinvent-gradient-end)"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    <defs>
      <clipPath id="clip0_fmp_warn">
        <rect
          width="18"
          height="18"
          fill="var(--color-text-inverse)"
          transform="translate(18 18) rotate(-180)"
        />
      </clipPath>
    </defs>
  </svg>
);

// ─── Component ────────────────────────────────────────────────────────────────

export interface FullScreenMarkdownPreviewProps {
  onClose: () => void;
  chatSessionId?: string;
  projectId?: string;
  onOpenPublishedCode?: (request: PublishedCodeLaunchRequest) => void;
}

const FullScreenMarkdownPreview: React.FC<FullScreenMarkdownPreviewProps> = ({
  onClose: _onClose,
  chatSessionId,
  projectId: _projectId,
  onOpenPublishedCode,
}) => {
  const { mode } = useTheme();
  const { document: journeyDocument } = useStrategyFlowStore();
  const rawProgress = useStepProgress();
  const progressSessionId = useStepProgressStore((s) => s.currentSessionId);
  // Only use progress belonging to the current chat session — stale data from a previous
  // session would match the new journey's step indices and incorrectly show green dots.
  const sessionProgressMatch =
    !!progressSessionId &&
    (!chatSessionId || progressSessionId === chatSessionId);
  const completedSteps = sessionProgressMatch ? rawProgress.completedSteps : [];
  const startedSteps = sessionProgressMatch ? rawProgress.startedSteps : [];
  const stepUuidByStepKey = sessionProgressMatch
    ? rawProgress.stepUuidByStepKey
    : {};
  const currentStepId = sessionProgressMatch ? rawProgress.currentStepId : null;
  const { activeStepId } = useRightPanel();

  // ── Invite dropdown state ────────────────────────────────────────────────
  const [isInviteDropdownOpen, setIsInviteDropdownOpen] = useState(false);
  const [stepCollaborators, setStepCollaborators] = useState<
    StepCollaborator[]
  >([]);
  const inviteButtonRef = useRef<HTMLButtonElement>(null);

  const orderedJourneySteps = useMemo(
    () =>
      journeyDocument
        ? getAllStepsInHierarchyOrder(
            journeyDocument.phases ?? [],
            journeyDocument.steps ?? [],
          )
        : [],
    [journeyDocument],
  );

  const stepKeyByStepId = useMemo(() => {
    const map = new Map<string, string>();
    orderedJourneySteps.forEach((step, index) => {
      map.set(step.id, `step-${index + 1}`);
    });
    return map;
  }, [orderedJourneySteps]);

  const activeTabSnapshot = useTabContentStore((state) =>
    chatSessionId ? state.contentByChatId[chatSessionId] : undefined,
  );
  const isCollabChatSession = activeTabSnapshot?.chatType === "collab-chat";
  const collabStepAccess = activeTabSnapshot?.collab;
  const allowedCollabStepIds = useMemo(() => {
    if (!isCollabChatSession) return null;

    const allowedStepIds = new Set<string>();
    (collabStepAccess ?? []).forEach((entry: CollabStepAccessFromApi) => {
      const stepId =
        typeof entry?.step_id === "string" ? entry.step_id.trim() : "";
      if (!stepId || !isCollabStepAccessible(entry.collab_status)) return;
      allowedStepIds.add(stepId);
    });

    return allowedStepIds;
  }, [isCollabChatSession, collabStepAccess]);
  const isStepSelectable = useCallback(
    (stepId: string) => {
      if (allowedCollabStepIds === null) return true;
      const matchedStep = journeyDocument
        ? findStepByIdentifier(journeyDocument.steps, stepId)
        : null;
      const resolvedStepUuid = matchedStep
        ? resolveStepUuid(matchedStep, stepUuidByStepKey)
        : null;
      if (resolvedStepUuid && allowedCollabStepIds.has(resolvedStepUuid)) {
        return true;
      }
      return allowedCollabStepIds.has(stepId);
    },
    [allowedCollabStepIds, journeyDocument, stepUuidByStepKey],
  );
  const firstSelectableStepId = useMemo(
    () =>
      orderedJourneySteps.find((step) => isStepSelectable(step.id))?.id ?? null,
    [orderedJourneySteps, isStepSelectable],
  );

  // ── Initial step: prefer the step that was active on the canvas ────────────
  const initialStepId = useMemo(() => {
    if (!journeyDocument) return null;
    const activeStep = findStepByIdentifier(
      journeyDocument.steps,
      activeStepId,
    );
    if (activeStep && isStepSelectable(activeStep.id)) {
      return activeStep.id;
    }
    const currentStep = findStepByIdentifier(
      journeyDocument.steps,
      currentStepId,
    );
    if (currentStep && isStepSelectable(currentStep.id)) {
      return currentStep.id;
    }
    return firstSelectableStepId;
  }, [
    journeyDocument,
    activeStepId,
    currentStepId,
    firstSelectableStepId,
    isStepSelectable,
  ]);

  const [selectedStepId, setSelectedStepId] = useState<string | null>(
    initialStepId,
  );

  useEffect(() => {
    if (!journeyDocument) return;

    const selectedStepExists = selectedStepId
      ? findStepByIdentifier(journeyDocument.steps, selectedStepId)
      : null;

    if (selectedStepExists && isStepSelectable(selectedStepExists.id)) return;

    const nextStepId = initialStepId ?? firstSelectableStepId;
    if (nextStepId !== selectedStepId) {
      setSelectedStepId(nextStepId);
    }
  }, [
    journeyDocument,
    initialStepId,
    firstSelectableStepId,
    selectedStepId,
    isStepSelectable,
  ]);

  // ── Initially expand the phase that contains the selected step ─────────────
  const [expandedPhaseIds, setExpandedPhaseIds] = useState<Set<string>>(() => {
    if (!journeyDocument || !initialStepId) return new Set<string>();
    const step = journeyDocument.steps.find((s) => s.id === initialStepId);
    return step ? new Set([step.phaseId]) : new Set<string>();
  });

  // ── Collaborative edit mode ──────────────────────────────────────────────
  const [isEditMode, setIsEditMode] = useState(false);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const [canEditSelectedStep, setCanEditSelectedStep] = useState<
    boolean | null
  >(null);
  const [canManageSelectedStep, setCanManageSelectedStep] = useState<
    boolean | null
  >(null);
  const [selectedStepEditMode, setSelectedStepEditMode] =
    useState<VisualizationEditMode>(null);

  // Reset edit mode when step changes
  useEffect(() => {
    setIsEditMode(false);
    setHasUnsavedEdits(false);
    setCanEditSelectedStep(null);
    setCanManageSelectedStep(null);
    setSelectedStepEditMode(null);
    setStepCollaborators([]);
  }, [selectedStepId]);

  // ── Markdown fetch state ───────────────────────────────────────────────────
  const [apiMarkdown, _setApiMarkdown] =
    useState<VisualizationApiResponse | null>(null);
  /**
   * Non-null when the step has a source-code visualization row alongside a
   * markdown row (reverse-engineering mode). In that case apiMarkdown holds the
   * markdown report and sourceCodeVisualization holds the repo metadata used to
   * build the "Go to editor" launch request.
   */
  const [sourceCodeVisualization, setSourceCodeVisualization] =
    useState<VisualizationApiResponse | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [noPreview, setNoPreview] = useState(false);
  const lastFetchedUuidRef = useRef<string | null>(null);
  const inFlightMarkdownFetchKeyRef = useRef<string | null>(null);

  // ── Heading / scroll-spy state ─────────────────────────────────────────────
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [activeHeadingId, setActiveHeadingId] = useState<string>("");
  const contentRef = useRef<HTMLDivElement>(null);

  const getAllVisualizationsByStepId = useGetAllVisualizationsByStepId();
  const canEditVisualization = useCanEditVisualization();
  const projectSyncVersion = useEntitySyncStore((s) => s.projectSyncVersion);
  const getMarkdownPreviewForStep = useTabContentStore(
    (s) => s.getMarkdownPreviewForStep,
  );
  const setMarkdownPreviewForStep = useTabContentStore(
    (s) => s.setMarkdownPreviewForStep,
  );
  const getNoMarkdownPreviewForStep = useTabContentStore(
    (s) => s.getNoMarkdownPreviewForStep,
  );
  const setNoMarkdownPreviewForStep = useTabContentStore(
    (s) => s.setNoMarkdownPreviewForStep,
  );

  // ── Resolve UUID for the selected step (used for API call) ─────────────────
  const selectedStepUuid = useMemo(() => {
    if (!journeyDocument || !selectedStepId) return null;
    const step = findStepByIdentifier(journeyDocument.steps, selectedStepId);
    if (!step) return null;
    return resolveStepUuid(step, stepUuidByStepKey);
  }, [journeyDocument, selectedStepId, stepUuidByStepKey]);
  const selectedStepRuntimeStatus = useMemo<StepStatus>(() => {
    if (!journeyDocument || !selectedStepId) return "default";
    const step = findStepByIdentifier(journeyDocument.steps, selectedStepId);
    if (!step) return "default";
    return getStepStatus(
      step,
      completedSteps,
      startedSteps,
      currentStepId,
      stepUuidByStepKey,
      stepKeyByStepId,
    );
  }, [
    journeyDocument,
    selectedStepId,
    completedSteps,
    startedSteps,
    currentStepId,
    stepUuidByStepKey,
    stepKeyByStepId,
  ]);
  const selectedStepDocumentStatus = useMemo(() => {
    if (!journeyDocument || !selectedStepId) return "";
    const step = findStepByIdentifier(journeyDocument.steps, selectedStepId);
    if (!step) return "";
    const rawStatus = (step as unknown as { status?: unknown }).status;
    return typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
  }, [journeyDocument, selectedStepId]);
  const isSelectedStepDocumentExecuted = useMemo(() => {
    if (!selectedStepDocumentStatus) return false;
    return [
      "completed",
      "complete",
      "execution_completed",
      "execution complete",
      "execution-completed",
      "failed",
      "error",
      "execution_failed",
      "resolved",
      "success",
      "done",
      "blocked",
    ].includes(selectedStepDocumentStatus);
  }, [selectedStepDocumentStatus]);
  const shouldSkipStepApiCalls =
    selectedStepRuntimeStatus === "in_progress" ||
    (selectedStepRuntimeStatus === "default" &&
      !isSelectedStepDocumentExecuted);
  const canEditCacheKey = selectedStepUuid
    ? `${selectedStepUuid}:${projectSyncVersion}`
    : null;

  useEffect(() => {
    if (!canEditCacheKey) return;
    const cacheKey = canEditCacheKey;

    return () => {
      canEditPermissionCache.delete(cacheKey);
      canManagePermissionCache.delete(cacheKey);
      canEditModeCache.delete(cacheKey);
      canEditCollaboratorsCache.delete(cacheKey);
      // Note: intentionally NOT deleting canEditPermissionRequests here so that
      // in-flight requests are reused on remount (e.g. React Strict Mode double-
      // mount or Deliverables→Journey→Deliverables tab round-trip) and the
      // can-edit API is not called twice for the same step.
    };
  }, [canEditCacheKey]);

  const markdownContent = useMemo(
    () => getMarkdownFromPreviewResponse(apiMarkdown),
    [apiMarkdown],
  );
  const selectedVisualizationType = useMemo(() => {
    return normalizeVisualizationType(apiMarkdown?.visualization_type);
  }, [apiMarkdown?.visualization_type]);

  const imageUrlCandidates = useMemo(
    () => getImageUrlCandidatesFromPreviewResponse(apiMarkdown),
    [apiMarkdown],
  );
  const [resolvedImageUrl, setResolvedImageUrl] = useState("");
  const [isResolvingTopImage, setIsResolvingTopImage] = useState(false);
  const [imageResolveRetryKey, setImageResolveRetryKey] = useState(0);
  const imageRenderRetryRef = useRef(0);
  const hasPollinationsCandidate = useMemo(
    () =>
      imageUrlCandidates.some(
        (url) => isPollinationsPromptUrl(url) || isPollinationsDirectUrl(url),
      ),
    [imageUrlCandidates],
  );

  useEffect(() => {
    imageRenderRetryRef.current = 0;
  }, [imageUrlCandidates]);

  useEffect(() => {
    let cancelled = false;
    const shouldCancel = () => cancelled;

    setResolvedImageUrl("");

    if (imageUrlCandidates.length === 0) {
      setIsResolvingTopImage(false);
      return () => {
        cancelled = true;
      };
    }

    setIsResolvingTopImage(true);

    const resolveFirstRenderableImage = async () => {
      for (const candidate of imageUrlCandidates) {
        const precheckUrls = getPrecheckUrlsForImageCandidate(candidate);

        const hasPollinationsUrl = precheckUrls.some(
          (url) => isPollinationsDirectUrl(url) || isPollinationsPromptUrl(url),
        );

        if (hasPollinationsUrl && precheckUrls.length > 1) {
          const preferredUrl = precheckUrls[0];
          const fallbackUrl = precheckUrls[1];

          // Keep Pollinations total attempts bounded at 3: 2 on rewritten URL, 1 on original fallback.
          const preferredConfig = getRetryConfigForUrl(
            preferredUrl,
            Math.max(POLLINATIONS_MAX_RETRIES - 1, 1),
          );
          const preferredLoadableUrl = await canLoadImageWithRetry(
            preferredUrl,
            preferredConfig,
            shouldCancel,
          );
          if (shouldCancel()) return;
          if (preferredLoadableUrl) {
            setResolvedImageUrl(preferredLoadableUrl);
            setIsResolvingTopImage(false);
            return;
          }

          await sleep(POLLINATIONS_RETRY_DELAY_MS);
          if (shouldCancel()) return;

          const fallbackConfig = getRetryConfigForUrl(fallbackUrl, 1);
          const fallbackLoadableUrl = await canLoadImageWithRetry(
            fallbackUrl,
            fallbackConfig,
            shouldCancel,
          );
          if (shouldCancel()) return;
          if (fallbackLoadableUrl) {
            setResolvedImageUrl(fallbackLoadableUrl);
            setIsResolvingTopImage(false);
            return;
          }

          continue;
        }

        for (const precheckUrl of precheckUrls) {
          const retryConfig = getRetryConfigForUrl(precheckUrl);
          const loadableUrl = await canLoadImageWithRetry(
            precheckUrl,
            retryConfig,
            shouldCancel,
          );
          if (shouldCancel()) return;
          if (loadableUrl) {
            setResolvedImageUrl(loadableUrl);
            setIsResolvingTopImage(false);
            return;
          }
        }
      }

      if (!shouldCancel()) {
        setIsResolvingTopImage(false);
      }
    };

    void resolveFirstRenderableImage();

    return () => {
      cancelled = true;
    };
  }, [imageUrlCandidates, imageResolveRetryKey]);

  const handleResolvedImageError = useCallback(() => {
    if (imageRenderRetryRef.current >= MAX_RENDER_RECHECKS) {
      setResolvedImageUrl("");
      setIsResolvingTopImage(false);
      return;
    }

    imageRenderRetryRef.current += 1;
    setResolvedImageUrl("");
    setIsResolvingTopImage(true);
    setImageResolveRetryKey((prev) => prev + 1);
  }, []);

  const hasImageCandidate = imageUrlCandidates.length > 0;
  const renderedMarkdownContent = useMemo(
    () =>
      hasImageCandidate
        ? stripLeadingMarkdownImage(markdownContent)
        : markdownContent,
    [hasImageCandidate, markdownContent],
  );
  const markdownSegments = useMemo(
    () => splitMarkdownByMermaid(renderedMarkdownContent),
    [renderedMarkdownContent],
  );
  const shouldRenderTopImage = useMemo(
    () => Boolean(resolvedImageUrl),
    [resolvedImageUrl],
  );

  useEffect(() => {
    _setApiMarkdown(null);
    setSourceCodeVisualization(null);
    setHeadings([]);
    setActiveHeadingId("");
    setNoPreview(false);
    setFetchError(null);
    lastFetchedUuidRef.current = null;
    inFlightMarkdownFetchKeyRef.current = null;
  }, [selectedStepId]);

  useEffect(() => {
    if (!selectedStepUuid) return;

    if (!chatSessionId) return;

    const cachedMarkdown = getMarkdownPreviewForStep(
      chatSessionId,
      selectedStepUuid,
    );
    if (cachedMarkdown) {
      _setApiMarkdown(cachedMarkdown);
      setNoPreview(false);
      setFetchError(null);
      lastFetchedUuidRef.current = selectedStepUuid;
      // For markdown-type cached results, a paired source-code visualization may
      // also exist (reverse-engineering steps). Don't short-circuit — let the
      // full fetch below run so sourceCodeVisualization is hydrated correctly.
      if (cachedMarkdown.visualization_type !== "markdown") {
        return;
      }
    }

    const cachedNoPreview = getNoMarkdownPreviewForStep(
      chatSessionId,
      selectedStepUuid,
    );
    if (cachedNoPreview) {
      setNoPreview(true);
    }

    // Do not call APIs for steps that are not yet execution-ready.
    // When runtime status changes to executed, this effect re-runs and fetches.
    if (shouldSkipStepApiCalls) {
      setFetchError(null);
      // Keep the in-progress state UI visible instead of "No preview found".
      if (!cachedMarkdown && selectedStepRuntimeStatus === "in_progress") {
        setNoPreview(false);
      }
      lastFetchedUuidRef.current = selectedStepUuid;
      return;
    }

    // Dedup: skip if already fetched this UUID and have a result
    if (
      lastFetchedUuidRef.current === selectedStepUuid &&
      (apiMarkdown || noPreview || fetchError)
    ) {
      return;
    }
    lastFetchedUuidRef.current = selectedStepUuid;

    const fetchKey = `${chatSessionId}:${selectedStepUuid}`;
    if (
      inFlightMarkdownFetchKeyRef.current === fetchKey ||
      inFlightVisualizationFetchKeys.has(fetchKey)
    ) {
      return;
    }

    const fetchData = async () => {
      inFlightMarkdownFetchKeyRef.current = fetchKey;
      inFlightVisualizationFetchKeys.add(fetchKey);
      try {
        setIsFetching(true);
        setFetchError(null);
        setNoPreview(false);

        const allViz = await getAllVisualizationsByStepId(selectedStepUuid);
        const vizList = allViz.visualizations ?? [];

        const mdViz =
          vizList.find((v) => v?.visualization_type === "markdown") ?? null;
        const scViz =
          vizList.find((v) => v?.visualization_type === "source-code") ?? null;
        const otherViz =
          vizList.find((v) => {
            const t = v?.visualization_type
              ?.trim()
              .toLowerCase()
              .replace(/_/g, "-");
            return t === "app-url" || t === "html";
          }) ?? null;

        // Reverse engineering: both markdown report AND source-code repo metadata exist.
        // Show the markdown report as main content; store source-code for "Go to editor".
        if (mdViz && scViz) {
          _setApiMarkdown(mdViz);
          setSourceCodeVisualization(scViz);
          setMarkdownPreviewForStep(chatSessionId, selectedStepUuid, mdViz);
          setNoMarkdownPreviewForStep(chatSessionId, selectedStepUuid, false);
          const content = getMarkdownFromPreviewResponse(mdViz);
          if (!content || content.trim().length === 0) {
            setNoPreview(true);
            setNoMarkdownPreviewForStep(chatSessionId, selectedStepUuid, true);
          }
          return;
        }

        // Forward engineering (source-code only) or app-url: show existing banner behaviour.
        const primaryViz = scViz ?? otherViz ?? mdViz;
        if (primaryViz) {
          _setApiMarkdown(primaryViz);
          setSourceCodeVisualization(null);
          setMarkdownPreviewForStep(
            chatSessionId,
            selectedStepUuid,
            primaryViz,
          );
          setNoMarkdownPreviewForStep(chatSessionId, selectedStepUuid, false);
          const content = getMarkdownFromPreviewResponse(primaryViz);
          if (
            primaryViz.visualization_type === "markdown" &&
            (!content || content.trim().length === 0)
          ) {
            setNoPreview(true);
            setNoMarkdownPreviewForStep(chatSessionId, selectedStepUuid, true);
          }
          return;
        }

        // Nothing found
        setNoPreview(true);
        setNoMarkdownPreviewForStep(chatSessionId, selectedStepUuid, true);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unable to load preview";
        if (
          message.toLowerCase().includes("no markdown visualization") ||
          message.toLowerCase().includes("visualizations not found") ||
          message.toLowerCase().includes("not found for the given step_id")
        ) {
          setNoPreview(true);
          setFetchError(null);
          setNoMarkdownPreviewForStep(chatSessionId, selectedStepUuid, true);
        } else {
          setFetchError(message);
        }
      } finally {
        inFlightVisualizationFetchKeys.delete(fetchKey);
        if (inFlightMarkdownFetchKeyRef.current === fetchKey) {
          inFlightMarkdownFetchKeyRef.current = null;
        }
        setIsFetching(false);
      }
    };
    void fetchData();
  }, [
    selectedStepUuid,
    chatSessionId,
    getAllVisualizationsByStepId,
    getMarkdownPreviewForStep,
    setMarkdownPreviewForStep,
    getNoMarkdownPreviewForStep,
    setNoMarkdownPreviewForStep,
    apiMarkdown,
    noPreview,
    fetchError,
    selectedStepRuntimeStatus,
    shouldSkipStepApiCalls,
  ]);

  useEffect(() => {
    if (!selectedStepUuid || !canEditCacheKey) {
      return;
    }

    // Permission checks are unnecessary for in-progress and unexecuted steps.
    if (shouldSkipStepApiCalls) {
      setCanEditSelectedStep(false);
      setCanManageSelectedStep(false);
      setSelectedStepEditMode(null);
      setStepCollaborators([]);
      return;
    }

    const cacheKey = canEditCacheKey as string;

    const cachedCanEdit = canEditPermissionCache.get(cacheKey);
    if (typeof cachedCanEdit === "boolean") {
      setCanEditSelectedStep(cachedCanEdit);
      setCanManageSelectedStep(canManagePermissionCache.get(cacheKey) ?? false);
      setSelectedStepEditMode(canEditModeCache.get(cacheKey) ?? null);
      setStepCollaborators(canEditCollaboratorsCache.get(cacheKey) ?? []);
      return;
    }

    let cancelled = false;

    const requestPromise =
      canEditPermissionRequests.get(cacheKey) ??
      canEditVisualization(selectedStepUuid).then(
        (response) => ({
          canEdit: Boolean(response.can_edit),
          canManage: Boolean(response.can_manage),
          editMode:
            response.edit_mode === "collab" ||
            response.edit_mode === "non-collab"
              ? response.edit_mode
              : null,
          collaborators: Array.isArray(response.collaborators)
            ? (response.collaborators as StepCollaborator[])
            : [],
        }),
        () => ({
          canEdit: false,
          canManage: false,
          editMode: null,
          collaborators: [],
        }),
      );

    canEditPermissionRequests.set(cacheKey, requestPromise);

    void requestPromise
      .then((response) => {
        if (cancelled) return;
        canEditPermissionCache.set(cacheKey, response.canEdit);
        canManagePermissionCache.set(cacheKey, response.canManage);
        canEditModeCache.set(cacheKey, response.editMode);
        canEditCollaboratorsCache.set(cacheKey, response.collaborators);
        canEditPermissionRequests.delete(cacheKey);
        setCanEditSelectedStep(response.canEdit);
        setCanManageSelectedStep(response.canManage);
        setSelectedStepEditMode(response.editMode);
        setStepCollaborators(response.collaborators);
      })
      .catch(() => {
        if (cancelled) return;
        canEditPermissionRequests.delete(cacheKey);
        setCanEditSelectedStep(false);
        setCanManageSelectedStep(false);
        setSelectedStepEditMode(null);
        setStepCollaborators([]);
      });

    return () => {
      cancelled = true;
    };
  }, [
    canEditVisualization,
    selectedStepUuid,
    canEditCacheKey,
    shouldSkipStepApiCalls,
  ]);

  // ── Collect headings after content renders ─────────────────────────────────
  // Walk every heading level (h1–h6) so deep document outlines like
  // "1.1.1 Foo" / "2.1.1 Bar" — which markdown commonly renders as h4
  // or h5 — still surface in the TOC. Sidebar styling for h4..h6 lives
  // in `.fmp-toc-list-item--h4..h6` so the deeper entries pick up
  // counter-prefixes and indents instead of being dropped.
  const collectHeadings = useCallback(() => {
    if (!contentRef.current) return;
    const elements = contentRef.current.querySelectorAll<HTMLHeadingElement>(
      "h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]",
    );

    const newHeadings: Heading[] = [];
    elements.forEach((elem) => {
      newHeadings.push({
        id: elem.id,
        text: elem.textContent || "",
        level: Number(elem.tagName.substring(1)),
      });
    });
    setHeadings(newHeadings);
  }, []);

  // Re-collect TOC headings whenever the rendered markdown DOM
  // changes. We watch `contentRef` with a MutationObserver instead of
  // depending on React state so the collection is immune to commit-
  // timing races.
  //
  // Why a deps-based effect (apiMarkdown / markdownSegments / step id)
  // is not enough: navigating from a completed step → in-progress step
  // → back to the completed step often re-uses the *same* cached
  // `apiMarkdown` reference and produces an identical
  // `markdownSegments` array. ReactMarkdown's mount commits the
  // heading DOM on the next frame, but by then the deps haven't
  // changed again, so a single `requestAnimationFrame` we schedule on
  // step-switch can fire while ReactMarkdown is still mid-mount —
  // `rehype-slug` hasn't flushed `id` attributes yet, `querySelectorAll`
  // returns 0 headings, and the TOC sublist disappears until something
  // else nudges the effect.
  //
  // The MutationObserver fires whenever ReactMarkdown's subtree
  // actually attaches the heading nodes (with their ids), so we always
  // re-collect after a real DOM commit. We also kick off one
  // collection on mount / step change to populate the TOC when the
  // markdown is rendered synchronously and no future mutations occur.
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    let rafId: number | null = null;
    const scheduleCollect = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        collectHeadings();
      });
    };

    scheduleCollect();
    const observer = new MutationObserver(scheduleCollect);
    observer.observe(container, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [collectHeadings, selectedStepId]);

  useEffect(() => {
    const container = contentRef.current;
    if (!container || headings.length === 0) return;

    const handleScroll = () => {
      const containerRect = container.getBoundingClientRect();
      const triggerOffset = containerRect.top + 150;
      const isNearBottom =
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - 20;

      let currentId = headings[0].id;
      for (const heading of headings) {
        const elem = document.getElementById(heading.id);
        if (elem) {
          const rect = elem.getBoundingClientRect();
          if (rect.top <= triggerOffset) {
            currentId = heading.id;
          }
        }
      }
      if (isNearBottom) {
        currentId = headings[headings.length - 1].id;
      }
      setActiveHeadingId((prev) => (prev !== currentId ? currentId : prev));
    };

    // Initialize the active heading right away
    handleScroll();

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [headings]);

  const scrollToHeading = (id: string) => {
    const container = contentRef.current;
    const elem = document.getElementById(id);
    if (container && elem) {
      const relativeTop =
        elem.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop;
      container.scrollTo({ top: relativeTop - 20, behavior: "smooth" });
      setActiveHeadingId(id);
    }
  };

  // ── Phase accordion: phases expand/collapse independently ─
  const togglePhase = useCallback(
    (phaseId: string) => {
      if (isEditMode && hasUnsavedEdits) {
        window.alert(
          "You have unsaved changes. Please Save or Discard the changes before proceeding.",
        );
        return;
      }

      setExpandedPhaseIds((prev) => {
        const next = new Set(prev);
        if (next.has(phaseId)) {
          next.delete(phaseId);
        } else {
          next.add(phaseId);
        }
        return next;
      });

      if (journeyDocument && !expandedPhaseIds.has(phaseId)) {
        const phaseSteps = journeyDocument.steps
          .filter((s) => s.phaseId === phaseId)
          .sort((a, b) => a.order - b.order);
        const firstSelectablePhaseStep = phaseSteps.find((step) =>
          isStepSelectable(step.id),
        );
        if (firstSelectablePhaseStep) {
          setSelectedStepId(firstSelectablePhaseStep.id);
        }
      }
    },
    [
      journeyDocument,
      expandedPhaseIds,
      isEditMode,
      hasUnsavedEdits,
      isStepSelectable,
    ],
  );

  const handleStepSelect = useCallback(
    (stepId: string, phaseId: string) => {
      if (isEditMode && hasUnsavedEdits && stepId !== selectedStepId) {
        window.alert(
          "You have unsaved changes. Please Save or Discard the changes before proceeding.",
        );
        return;
      }
      if (!isStepSelectable(stepId)) {
        return;
      }

      setSelectedStepId(stepId);
      setExpandedPhaseIds((prev) => {
        if (prev.has(phaseId)) {
          return prev;
        }
        const next = new Set(prev);
        next.add(phaseId);
        return next;
      });
    },
    [isEditMode, hasUnsavedEdits, selectedStepId, isStepSelectable],
  );

  // ── Derived data ───────────────────────────────────────────────────────────
  const phases: StrategyFlowPhase[] = useMemo(
    () =>
      [...(journeyDocument?.phases ?? [])].sort((a, b) => a.order - b.order),
    [journeyDocument],
  );

  const phaseIdSet = useMemo(
    () => new Set(phases.map((phase) => phase.id)),
    [phases],
  );

  const stepsByPhaseId = useMemo(() => {
    const map: Record<string, StrategyFlowStep[]> = {};
    for (const step of journeyDocument?.steps ?? []) {
      if (!map[step.phaseId]) map[step.phaseId] = [];
      map[step.phaseId].push(step);
    }

    for (const phase of journeyDocument?.phases ?? []) {
      map[phase.id] = getPhaseStepsInHierarchyOrder(phase, map[phase.id] ?? []);
    }

    return map;
  }, [journeyDocument]);

  useEffect(() => {
    setExpandedPhaseIds((prev) => {
      const next = new Set<string>();
      prev.forEach((phaseId) => {
        if (phaseIdSet.has(phaseId)) {
          next.add(phaseId);
        }
      });

      if (next.size === prev.size) {
        return prev;
      }

      return next;
    });
  }, [phaseIdSet]);

  const selectedStep = useMemo(() => {
    if (!journeyDocument || !selectedStepId) return null;
    return (
      journeyDocument.steps.find((step) => step.id === selectedStepId) ?? null
    );
  }, [journeyDocument, selectedStepId]);

  const selectedPhase = useMemo(() => {
    if (!journeyDocument || !selectedStep) return null;
    return (
      journeyDocument.phases.find(
        (phase) => phase.id === selectedStep.phaseId,
      ) ?? null
    );
  }, [journeyDocument, selectedStep]);

  const expandedVisiblePhaseCount = useMemo(
    () =>
      phases.reduce(
        (count, phase) => (expandedPhaseIds.has(phase.id) ? count + 1 : count),
        0,
      ),
    [phases, expandedPhaseIds],
  );

  const isAllPhasesCollapsed =
    phases.length > 0 && expandedVisiblePhaseCount === 0;

  useEffect(() => {
    if (!journeyDocument || phases.length === 0) {
      return;
    }

    if (selectedStepId) {
      const selectedStep = findStepByIdentifier(
        journeyDocument.steps,
        selectedStepId,
      );
      if (selectedStep && expandedPhaseIds.has(selectedStep.phaseId)) {
        return;
      }
    }

    const firstExpandedPhase = phases.find((phase) =>
      expandedPhaseIds.has(phase.id),
    );
    if (!firstExpandedPhase) {
      return;
    }

    const phaseSteps = stepsByPhaseId[firstExpandedPhase.id] ?? [];
    const nextStepId =
      phaseSteps.find((step) => isStepSelectable(step.id))?.id ?? null;
    if (nextStepId && nextStepId !== selectedStepId) {
      setSelectedStepId(nextStepId);
    }
  }, [
    journeyDocument,
    phases,
    expandedPhaseIds,
    stepsByPhaseId,
    isStepSelectable,
    selectedStepId,
  ]);

  // For reverse engineering both rows exist: sourceCodeVisualization has the repo
  // metadata; apiMarkdown has the report. For forward engineering only source-code
  // exists in apiMarkdown.
  const sourceCodeLaunchRequest = useMemo(
    () =>
      buildPublishedCodeLaunchRequest(
        sourceCodeVisualization ??
          (apiMarkdown?.visualization_type === "source-code"
            ? apiMarkdown
            : null),
        selectedPhase?.title ?? "",
        selectedStep?.title ?? "",
      ),
    [
      sourceCodeVisualization,
      apiMarkdown,
      selectedPhase?.title,
      selectedStep?.title,
    ],
  );

  const appUrlLaunchRequest = useMemo(
    () => buildAppUrlLaunchRequest(apiMarkdown),
    [apiMarkdown],
  );

  // True only for pure forward-engineering steps (source-code row with no markdown report).
  // For reverse engineering, sourceCodeVisualization is set but apiMarkdown is the report,
  // so we render markdown normally and add a "Go to editor" button separately.
  const isReverseEngineering = sourceCodeVisualization !== null;
  const isSourceCodeVisualization =
    apiMarkdown?.visualization_type === "source-code" && !isReverseEngineering;
  const isAppUrlVisualization = selectedVisualizationType === "app-url";
  const isEditableVisualization =
    selectedVisualizationType === "html" ||
    selectedVisualizationType === "markdown";

  // ── Header badge — dynamic based on selected step status ────────────────────
  const selectedStepStatus = useMemo<StepStatus>(() => {
    if (!journeyDocument || !selectedStepId) return "default";
    const step = journeyDocument.steps.find((s) => s.id === selectedStepId);
    if (!step) return "default";
    return getStepStatus(
      step,
      completedSteps,
      startedSteps,
      currentStepId,
      stepUuidByStepKey,
      stepKeyByStepId,
    );
  }, [
    journeyDocument,
    selectedStepId,
    completedSteps,
    startedSteps,
    currentStepId,
    stepUuidByStepKey,
    stepKeyByStepId,
  ]);

  const workflowTitle = "Preview";

  const badgeLabel =
    selectedStepStatus === "completed"
      ? "Completed"
      : selectedStepStatus === "in_progress"
        ? "In Progress"
        : selectedStepStatus === "error"
          ? "Error"
          : "Not Started";

  const selectedStepLabel = selectedStep?.title?.trim() || "this step";

  const isCanEditLoading =
    Boolean(selectedStepUuid) && canEditSelectedStep === null;

  const shouldShowLoadingState =
    isFetching ||
    isCanEditLoading ||
    (selectedStepStatus === "in_progress" && !apiMarkdown && !noPreview);
  const shouldShowErrorState = !!fetchError && !shouldShowLoadingState;
  // For reverse engineering, the "Go to editor" button lives in the action bar
  // above the markdown content — the full-page banner is not needed.
  const shouldShowSourceCodeBanner =
    Boolean(sourceCodeLaunchRequest) &&
    !shouldShowErrorState &&
    !isReverseEngineering;
  const shouldShowAppUrlBanner =
    Boolean(appUrlLaunchRequest) && !shouldShowErrorState;

  const shouldShowEditButton =
    isEditableVisualization && canEditSelectedStep === true;
  const shouldUseCollaborativeRealtime =
    canEditSelectedStep === true && selectedStepEditMode === "collab";
  const shouldShowManageButton =
    shouldShowEditButton && canManageSelectedStep === true;
  const finalSubmitOnSave =
    selectedStepEditMode === "non-collab" ||
    (selectedStepEditMode === "collab" && canManageSelectedStep === true);

  const handleEditorSaved = useCallback(
    (savedContent: string) => {
      _setApiMarkdown((prev) => {
        if (!prev) return prev;

        const next = {
          ...prev,
          data: {
            ...(prev.data as Record<string, unknown>),
            visualization_output: savedContent,
            content: savedContent,
          },
        };

        if (chatSessionId && selectedStepUuid) {
          setMarkdownPreviewForStep(chatSessionId, selectedStepUuid, next);
        }

        return next;
      });

      setHasUnsavedEdits(false);
      setIsEditMode(false);
    },
    [chatSessionId, selectedStepUuid, setMarkdownPreviewForStep],
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="fmp-container">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <header className="fmp-header">
        <span className="fmp-header-title">{workflowTitle}</span>
        <div className="fmp-header-actions">
          <span
            className={`fmp-status-badge fmp-status-badge--${selectedStepStatus}`}
          >
            {badgeLabel}
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden
            >
              <path
                d="M3 4.5L6 7.5L9 4.5"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
      </header>

      {/* ── Invite team/collaborators dropdown ────────────────────────────────────────── */}
      <InviteTeamDropdown
        collaborators={stepCollaborators}
        isOpen={isInviteDropdownOpen}
        onClose={() => setIsInviteDropdownOpen(false)}
        triggerRef={inviteButtonRef}
        stepId={selectedStepUuid ?? undefined}
      />

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <div className="fmp-body">
        {/* ── Sidebar ─────────────────────────────────────────────────── */}
        <aside className="fmp-sidebar" aria-label="Journey phases and steps">
          {phases.map((phase) => {
            const isExpanded = expandedPhaseIds.has(phase.id);
            const phaseSteps = stepsByPhaseId[phase.id] ?? [];

            return (
              <div key={phase.id} className="fmp-phase-section">
                <button
                  type="button"
                  className="fmp-phase-header"
                  onClick={() => togglePhase(phase.id)}
                  aria-expanded={isExpanded}
                >
                  <AppTooltip
                    content={phase.title}
                    wrapperClassName="flex-1 min-w-0"
                  >
                    <span className="fmp-phase-title">{phase.title}</span>
                  </AppTooltip>
                  <svg
                    className={`fmp-phase-chevron${isExpanded ? " fmp-phase-chevron--open" : ""}`}
                    viewBox="0 0 16 16"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden
                  >
                    <path
                      d="M4 6L8 10L12 6"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                {isExpanded && phaseSteps.length > 0 && (
                  <ul className="fmp-steps-list" role="list">
                    {phaseSteps.map((step) => {
                      const isActive = selectedStepId === step.id;
                      const isStepDisabled = !isStepSelectable(step.id);
                      const status = isActive
                        ? selectedStepStatus
                        : getStepStatus(
                            step,
                            completedSteps,
                            startedSteps,
                            currentStepId,
                            stepUuidByStepKey,
                            stepKeyByStepId,
                          );

                      return (
                        <li
                          key={step.id}
                          className={`fmp-step-row fmp-step-row--${status}`}
                        >
                          {/* Connector line — spans only alongside the TOC items when active */}
                          {isActive && headings.length > 0 && (
                            <div
                              className={`fmp-step-connector fmp-step-connector--${status}`}
                            />
                          )}

                          <button
                            type="button"
                            className={`fmp-step-item${isActive ? " fmp-step-item--active" : ""}${isStepDisabled ? " fmp-step-item--disabled" : ""}`}
                            onClick={() =>
                              handleStepSelect(step.id, step.phaseId)
                            }
                            disabled={isStepDisabled}
                            aria-disabled={isStepDisabled ? "true" : undefined}
                            aria-current={isActive ? "true" : undefined}
                          >
                            <div className="fmp-step-icon-wrapper">
                              {status === "completed" ? (
                                <svg
                                  className="fmp-status-icon"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  xmlns="http://www.w3.org/2000/svg"
                                  aria-label="completed"
                                >
                                  <circle
                                    cx="8"
                                    cy="8"
                                    r="7"
                                    fill="var(--color-success)"
                                  />
                                </svg>
                              ) : (
                                <svg
                                  className="fmp-status-icon"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  xmlns="http://www.w3.org/2000/svg"
                                  aria-label={status.replace("_", " ")}
                                >
                                  <circle
                                    cx="8"
                                    cy="8"
                                    r="7"
                                    fill={
                                      status === "in_progress"
                                        ? "var(--color-warning)"
                                        : status === "error"
                                          ? "var(--color-danger)"
                                          : "var(--color-text-tertiary)"
                                    }
                                  />
                                  <rect
                                    x="7.25"
                                    y="4"
                                    width="1.5"
                                    height="5"
                                    rx="0.75"
                                    fill="var(--color-text-inverse)"
                                  />
                                  <circle
                                    cx="8"
                                    cy="11.5"
                                    r="1"
                                    fill="var(--color-text-inverse)"
                                  />
                                </svg>
                              )}
                            </div>
                            <span className="fmp-step-title">{step.title}</span>
                          </button>

                          {/* TOC headings inline under the active step */}
                          {isActive && headings.length > 0 && (
                            <ul className="fmp-toc-items" role="list">
                              {headings.map(({ id, text, level }) => {
                                const isActiveHeading = id === activeHeadingId;
                                return (
                                  <li
                                    key={id}
                                    className={`fmp-toc-list-item fmp-toc-list-item--h${level}`}
                                  >
                                    <button
                                      type="button"
                                      className={`fmp-toc-sub-item${isActiveHeading ? " fmp-toc-sub-item--active" : ""}`}
                                      onClick={() => scrollToHeading(id)}
                                    >
                                      <span className="fmp-toc-sub-item__text">
                                        {text}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </aside>

        <section className="fmp-main-pane" aria-label="Step preview panel">
          {shouldShowEditButton ||
          (isReverseEngineering &&
            sourceCodeLaunchRequest &&
            onOpenPublishedCode) ? (
            <div className="fmp-main-actions">
              {/* ── "Go to editor" button for reverse-engineering steps ── */}
              {isReverseEngineering &&
              sourceCodeLaunchRequest &&
              onOpenPublishedCode ? (
                <button
                  type="button"
                  className="fmp-edit-toggle"
                  onClick={() => onOpenPublishedCode(sourceCodeLaunchRequest)}
                  title="Open repository in code editor"
                >
                  Go to editor
                </button>
              ) : null}

              {shouldShowEditButton && (
                <>
                  <button
                    type="button"
                    className="fmp-edit-toggle"
                    onClick={() => setIsEditMode((v) => !v)}
                    aria-pressed={isEditMode}
                    title={
                      canEditSelectedStep
                        ? isEditMode
                          ? "Switch to read-only preview"
                          : shouldUseCollaborativeRealtime
                            ? "Edit collaboratively"
                            : "Edit"
                        : "Edit is enabled only after the step is completed"
                    }
                    disabled={!canEditSelectedStep}
                  >
                    {isEditMode ? "View" : "Edit"}
                  </button>
                  {shouldShowManageButton ? (
                    <button
                      ref={inviteButtonRef}
                      type="button"
                      className="fmp-edit-toggle"
                      onClick={() => setIsInviteDropdownOpen((v) => !v)}
                      title="Manage collaborators"
                    >
                      Manage
                    </button>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {/* ── Main content: collaborative Monaco editor or read-only markdown ── */}
          {isEditMode && selectedStepUuid ? (
            <div style={{ flex: 1, overflow: "hidden", minHeight: 0 }}>
              <CollaborativeMonacoEditor
                docId={selectedStepUuid}
                initialContent={markdownContent}
                journeyId={
                  typeof apiMarkdown?.journey_id === "string"
                    ? apiMarkdown.journey_id
                    : undefined
                }
                messageId={
                  typeof apiMarkdown?.message_id === "string"
                    ? apiMarkdown.message_id
                    : undefined
                }
                language="markdown"
                enableRealtime={shouldUseCollaborativeRealtime}
                finalSubmitOnSave={finalSubmitOnSave}
                onDirtyChange={setHasUnsavedEdits}
                onSaved={handleEditorSaved}
                style={{ height: "100%" }}
              />
            </div>
          ) : null}

          {/* ── Main markdown content ────────────────────────────────────── */}
          <main
            ref={contentRef}
            className="fmp-content markdown-body md-preview-markdown"
            aria-label="Step markdown preview"
            style={
              isEditMode && selectedStepUuid ? { display: "none" } : undefined
            }
          >
            {isAllPhasesCollapsed ? (
              <div className="fmp-state-container">
                <div className="fmp-state-card">
                  <span aria-hidden>
                    <WarningIcon />
                  </span>
                  <span>Expand a phase to view execution output.</span>
                </div>
              </div>
            ) : shouldShowSourceCodeBanner && sourceCodeLaunchRequest ? (
              <div className="fmp-content-banner">
                <div className="fmp-content-banner__body">
                  <p className="fmp-content-banner__text">
                    Your code has been successfully generated and is ready for
                    review.
                  </p>
                  <div className="fmp-content-banner__line">
                    <span className="fmp-content-banner__text">
                      You can explore it in the code editor view.
                    </span>
                    {onOpenPublishedCode ? (
                      <button
                        type="button"
                        className="fmp-content-banner__button"
                        onClick={() =>
                          onOpenPublishedCode(sourceCodeLaunchRequest)
                        }
                      >
                        Go to editor
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : shouldShowAppUrlBanner && appUrlLaunchRequest ? (
              <div className="fmp-content-banner">
                <div className="fmp-content-banner__body">
                  <p className="fmp-content-banner__text">
                    Your application has been successfully deployed.
                  </p>
                  <p className="fmp-content-banner__text">
                    You can access your generated application here:{" "}
                    <a
                      href={appUrlLaunchRequest.appUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="fmp-content-banner__link"
                    >
                      {appUrlLaunchRequest.appUrl}
                    </a>
                  </p>
                </div>
              </div>
            ) : null}

            {isAllPhasesCollapsed ? null : shouldShowLoadingState ? (
              selectedStepStatus === "in_progress" ? (
                <div className="fmp-state-error" aria-live="polite">
                  <h4>Execution in progress: {selectedStepLabel}</h4>
                  <p>
                    {`We are still running ${selectedStepLabel}. The output will appear here shortly.`}
                  </p>
                </div>
              ) : (
                <div className="fmp-loading" aria-live="polite">
                  {`Preparing preview for ${selectedStepLabel}...`}
                </div>
              )
            ) : shouldShowErrorState ? (
              <div className="fmp-state-error">
                {fetchError
                  ?.toLowerCase()
                  .includes("visualizations not found") ||
                fetchError
                  ?.toLowerCase()
                  .includes("not found for the given step_id") ? (
                  <>
                    <h4>Execution is not started</h4>
                    <p>
                      Please wait while this step is picked up for execution
                    </p>
                  </>
                ) : (
                  <>
                    <h4>Failed to load content.</h4>
                    <p>{fetchError}</p>
                    <small>
                      Please select another step or try again later.
                    </small>
                  </>
                )}
              </div>
            ) : isSourceCodeVisualization || isAppUrlVisualization ? (
              <></>
            ) : noPreview || !apiMarkdown ? (
              <div className="fmp-state-container">
                <div className="fmp-state-card">
                  <span aria-hidden>
                    <WarningIcon />
                  </span>
                  <span>
                    {selectedStepId
                      ? "No preview found for this step"
                      : "Select a step to view its preview"}
                  </span>
                </div>
              </div>
            ) : (
              <>
                {isResolvingTopImage && hasPollinationsCandidate && (
                  <div
                    style={{
                      marginBottom: "12px",
                      color: "var(--color-text-secondary)",
                      fontSize: "12px",
                    }}
                  ></div>
                )}
                {shouldRenderTopImage && (
                  <div className="mb-4">
                    <img
                      src={resolvedImageUrl}
                      alt="Visualization Image"
                      loading="eager"
                      onError={handleResolvedImageError}
                      style={{
                        maxWidth: "25%",
                        height: "25%",
                        borderRadius: "var(--radius-md)",
                      }}
                    />
                  </div>
                )}
                {markdownSegments.map((segment, index) => {
                  if (segment.type === "mermaid") {
                    return (
                      <MermaidDiagram
                        key={`mermaid-${index}`}
                        chart={segment.content}
                        theme={mode === "dark" ? "dark" : "default"}
                      />
                    );
                  }

                  return (
                    <ReactMarkdown
                      key={`markdown-${index}`}
                      remarkPlugins={[remarkGfm]}
                      rehypePlugins={[rehypeSanitize, rehypeSlug]}
                    >
                      {segment.content}
                    </ReactMarkdown>
                  );
                })}
              </>
            )}
          </main>
        </section>
      </div>
    </div>
  );
};

export default FullScreenMarkdownPreview;
