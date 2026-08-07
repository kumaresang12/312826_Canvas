import React, {
  createContext,
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
  useContext,
} from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useUpdateNodeInternals,
  type Node as ReactFlowNode,
  type NodeChange as ReactFlowNodeChange,
  type NodeProps as ReactFlowNodeProps,
  type NodeTypes as ReactFlowNodeTypes,
} from "@xyflow/react";
import {
  MdExpandMore,
  MdExpandLess,
  MdCheck,
  MdInfo,
  MdOutlineRefresh,
} from "react-icons/md";
import { LuShare2 } from "react-icons/lu";

import AppTooltip from "../AppTooltip";
import type {
  StrategyFlowDocumentV3,
  StrategyFlowPhase,
  StrategyFlowSubPhase,
  StrategyFlowStep,
  StrategyFlowSubStep,
} from "../../utils/journeyFlowTypesV3";
import type { StrategyFlowDocument } from "../../utils/journeyFlowTypes";
import { migrateToV3 } from "../../utils/journeyFlowTypesV3";
import { removeStep } from "../../utils/journeyFlowCrud";
import { img } from "../../utils/assets";
import { resolveChatModelForSession } from "../../utils/resolveChatModel";
import HierarchicalJourneyFlowMode from "./HierarchicalJourneyFlowMode";
import { useDragToPan } from "./useDragToPan";
import FullScreenMarkdownPreview from "../FullScreenMarkdownPreview";
import agentIcon from "../../icons/agent.svg";
import definedIcon from "../../icons/defined.svg";
import draftIcon from "../../icons/edit-02.svg";
import readyForExecutionIcon from "../../icons/ready-for-execution.svg";
import reviewIcon from "../../icons/review.svg";
import xCloseIcon from "../../icons/x-close.svg";
import {
  useStepProgress,
  useStepProgressStore,
} from "../../stores/stepProgressStore";
import { useHitlStore } from "../../stores/useHitlStore";
import { useCanvasSessionStore } from "../../stores/canvasSessionStore";
import { useTabMetadataStore } from "../../stores/useTabMetadataStore";
import { useDraftStreamStore } from "../../stores/useDraftStreamStore";
import type { DraftStreamHandlers } from "../../stores/useDraftStreamStore";
import { useStrategyFlowStore } from "../../stores/strategyFlowStore";
import { useCanvasStore } from "../../stores/useCanvasStore";
import { useFlowKindStore } from "../../stores/useFlowKindStore";
import {
  getAccessToken,
  getCurrentUser,
  getStoredUserData,
} from "../../auth/authUtils";
import { useAuth } from "../../auth/hooks/useAuth";
import { HitlActionModal } from "./HitlActionModal";
import {
  API_BASE_URL,
  PublishedCodeSource,
  type JourneyExecutionTimingResponse,
  type UserItem,
  useGetJourneyDraft,
  useListUsers,
  useUpdateJourneyDraft,
  postHitlResponse,
  saveJourneyTemplate,
  fetchJourneyTemplates,
  DuplicateJourneyTemplateError,
  type SaveJourneyTemplateRequest,
  getJourneyTemplateDetails,
  republishJourneyTemplate,
} from "@/api/session-api";
import { authFetch } from "../../api/auth-fetch";
import { buildApiError, parseAndThrowApiError } from "../../errors";
import { ROUTE_PATHS } from "../../router/paths";
import type { TemplateContext } from "../TemplateStatusBar";

import JourneyElapsedTimer from "./JourneyElapsedTimer";
import JourneyFlowEmptyState from "./JourneyFlowEmptyState";
import "@xyflow/react/dist/style.css";
import { DiffEditor } from "@monaco-editor/react";
import { CgLoadbarDoc } from "react-icons/cg";
import { HiOutlineDocumentText } from "react-icons/hi";
import { RiErrorWarningLine } from "react-icons/ri";

// Sub-Activity Input UI (matches NewActivityDraftCard design)
const SubActivityInput: React.FC<{
  onSave?: (name: string, desc: string) => void;
  onCancel?: () => void;
  primaryColor?: string;
  colorWithOpacityFn?: (hex: string, opacity: number) => string;
}> = ({
  onSave,
  onCancel,
  primaryColor = "#0079D3",
  colorWithOpacityFn = colorWithOpacity,
}) => {
  const { t: tTooltip } = useTranslation("tooltips");
  const { t: tJourney } = useTranslation("journey");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  return (
    <div className="relative pt-3 pb-5">
      <div className="absolute top-0 left-3 z-10">
        <span
          className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium"
          style={{
            color: primaryColor,
            border: `1px solid ${primaryColor}`,
            backgroundColor: "var(--color-bg-default)",
          }}
        >
          {tJourney("labels?.newActivity")}
        </span>
      </div>

      <div
        className="relative rounded-md border p-3 pt-5"
        style={{
          borderColor: primaryColor,
          backgroundColor: colorWithOpacityFn(primaryColor, 0.04),
        }}
      >
        <input
          type="text"
          className="w-full h-7 rounded border border-[var(--color-border-default)] bg-transparent px-2 text-[var(--color-text-default)] text-xs font-normal outline-none"
          placeholder={tJourney("placeholders?.activityName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        <textarea
          className="mt-2 w-full h-10 resize-none rounded border border-[var(--color-border-default)] bg-transparent px-2 py-1 text-[var(--color-text-muted)] text-xs font-normal outline-none"
          placeholder={tJourney("placeholders?.description")}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          rows={2}
        />
      </div>

      <div
        className="absolute right-4 z-40 pointer-events-auto flex items-center gap-2"
        style={{ bottom: "10px" }}
      >
        <AppTooltip content={tTooltip("journey?.saveActivity")}>
          <button
            type="button"
            className="inline-flex items-center justify-center w-6 h-6 rounded border bg-[var(--color-bg-white)]"
            style={{ borderColor: primaryColor }}
            onClick={() => onSave?.(name.trim(), desc.trim())}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4.5 10L8.5 14L15.5 6.5"
                stroke={primaryColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </AppTooltip>
        <AppTooltip content={tTooltip("journey?.cancel")}>
          <button
            type="button"
            className="inline-flex items-center justify-center w-6 h-6 rounded border bg-[var(--color-bg-white)]"
            style={{ borderColor: primaryColor }}
            onClick={() => onCancel?.()}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 14 14"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M1 1L13 13M13 1L1 13"
                stroke={primaryColor}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </AppTooltip>
      </div>
    </div>
  );
};

// =============================================================================
// Types
// =============================================================================

interface HierarchicalJourneyFlowViewProps {
  document: StrategyFlowDocumentV3;
  journeyId?: string;
  journeyTiming?: JourneyExecutionTimingResponse | null;
  journeyTitle?: string;
  journeyStatus?: string;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onFileExplorerClick?: () => void;
  onSaveJourney?: () => void;
  /** Called after a draft PUT+GET completes so the parent can reload the authoritative document. */
  onDraftUpdated?: () => void;
  isReadOnly?: boolean;
  isCollabChat?: boolean;
  /** True when viewing a template in pending-approval state — hides edit/run/save toolbar buttons */
  isTemplatePreview: boolean;
  journeyRunStarted?: boolean;
  /** When 'canvas-overlay', deliverables render in Canvas overlay — not in this tab. */
  deliverablesHost?: "none" | "journey-tab" | "canvas-overlay";
  chatSessionId?: string;
  projectId?: string;
  onShowNotificationToast?: (payload: {
    title: string;
    message: string;
    variant: "success" | "error" | "info" | "warning";
  }) => void;
  onOpenPublishedCode?: (request: {
    source: PublishedCodeSource;
    folderPath?: string;
    repoId?: string;
    ref?: string;
    stepId?: string;
    phaseTitle: string;
    stepTitle: string;
  }) => void;
  templateStatus: string; // from chat session API "template_status" field
  currTemplateId: string; // from chat session API "template_id" field
  isTemplateOpened: string; // from chat session API "type" field
  onViewComments?: () => void;
  /** Opens the independent-copy share dialog for this chat session. */
  onShareSession?: () => void;
  /** Active chat streaming from the parent shell. */
  isShareDisabled?: boolean;
}

const TemplatePreviewContext = createContext(false);

interface PhaseCardProps {
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isExpanded: boolean;
  isTaskFocused?: boolean;
  focusedSubPhaseId?: string;
  focusedStepId?: string;
  selectedSubPhaseIds?: Set<string>;
  selectedStepIds?: Set<string>;
  containerRef?: (node: HTMLDivElement | null) => void;
  onToggleExpand: () => void;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onDeleteStep?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void | Promise<void>;
  onAddStep?: (
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
    anchorStep: StrategyFlowStep,
    title: string,
    description: string,
  ) => void | Promise<void>;
  onRunStep?: (step: StrategyFlowStep) => void | Promise<void>;
  liveStatusByStepId: Map<string, string>;
  isAddActivityDisabled?: boolean;
}

interface JourneyLocationState {
  isViewTask?: boolean;
  step_id?: string;
  openPublishDialog?: boolean;
}

interface SubPhaseCardProps {
  subPhase: StrategyFlowSubPhase;
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isTaskFocused?: boolean;
  isMarqueeSelected?: boolean;
  focusedStepId?: string;
  selectedStepIds?: Set<string>;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onDeleteStep?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void | Promise<void>;
  onAddStep?: (
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
    anchorStep: StrategyFlowStep,
    title: string,
    description: string,
  ) => void | Promise<void>;
  onRunStep?: (step: StrategyFlowStep) => void | Promise<void>;
  liveStatusByStepId: Map<string, string>;
  isAddActivityDisabled?: boolean;
}

interface StepItemProps {
  step: StrategyFlowStep;
  subPhase: StrategyFlowSubPhase;
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isTaskFocused?: boolean;
  isMarqueeSelected?: boolean;
  isInGroupSelection?: boolean;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onDeleteStep?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void | Promise<void>;
  onAddStep?: (
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
    anchorStep: StrategyFlowStep,
    title: string,
    description: string,
  ) => void | Promise<void>;
  onRunStep?: (step: StrategyFlowStep) => void | Promise<void>;
  liveStatusByStepId: Map<string, string>;
  isAddActivityDisabled?: boolean;
}

function collectRemovedStepIds(
  doc: StrategyFlowDocument,
  rootStepId: string,
): Set<string> {
  const removedStepIds = new Set<string>([rootStepId]);
  let changed = true;

  while (changed) {
    changed = false;
    for (const candidate of doc.steps ?? []) {
      const parentStepId =
        typeof candidate.parentStepId === "string"
          ? candidate.parentStepId
          : null;
      if (
        parentStepId &&
        removedStepIds.has(parentStepId) &&
        !removedStepIds.has(candidate.id)
      ) {
        removedStepIds.add(candidate.id);
        changed = true;
      }
    }
  }

  return removedStepIds;
}

function removeStepReferencesFromPhases(
  phases: StrategyFlowDocument["phases"],
  removedStepIds: Set<string>,
): StrategyFlowDocument["phases"] {
  return (phases ?? []).map((phase) => {
    const phaseRecord = phase as StrategyFlowDocument["phases"][number] & {
      subPhases?: Array<Record<string, unknown>>;
    };

    if (!Array.isArray(phaseRecord.subPhases)) {
      return phase;
    }

    return {
      ...phase,
      subPhases: phaseRecord.subPhases.map((subPhase) => ({
        ...subPhase,
        steps: Array.isArray(subPhase.steps)
          ? subPhase.steps.filter((candidateStep) => {
              const candidateId = (candidateStep as { id?: string }).id;
              return !candidateId || !removedStepIds.has(candidateId);
            })
          : subPhase.steps,
      })),
    };
  });
}

function ensureDraftHasNestedStepsInFlatIndex(
  draft: StrategyFlowDocument,
): StrategyFlowDocument {
  const stepsById = new Map<string, StrategyFlowStep>();

  for (const step of draft.steps ?? []) {
    if (step.id) {
      stepsById.set(step.id, step);
    }
  }

  for (const phase of draft.phases ?? []) {
    for (const subPhase of phase.subPhases ?? []) {
      for (const step of subPhase.steps ?? []) {
        if (step.id && !stepsById.has(step.id)) {
          // Template copies persist the authored nested canvas tree. Mirror
          // its steps into the flat index used by journeyFlowCrud operations.
          stepsById.set(step.id, step as StrategyFlowStep);
        }
      }
    }
  }

  return {
    ...draft,
    steps: Array.from(stepsById.values()),
  };
}

function buildDraftAfterStepDelete(
  draft: StrategyFlowDocument,
  stepId: string,
): StrategyFlowDocument {
  const indexedDraft = ensureDraftHasNestedStepsInFlatIndex(draft);
  const removedStepIds = collectRemovedStepIds(indexedDraft, stepId);
  const removedDraft = removeStep(indexedDraft, stepId, {
    removeDescendants: true,
    skipRenumbering: true,
  });

  return {
    ...removedDraft,
    phases: removeStepReferencesFromPhases(removedDraft.phases, removedStepIds),
  };
}

function collectAllDraftStepIds(draft: StrategyFlowDocument): Set<string> {
  const ids = new Set<string>();

  (draft.steps ?? []).forEach((step) => {
    if (typeof step.id === "string" && step.id.length > 0) {
      ids.add(step.id);
    }
  });

  (draft.phases ?? []).forEach((phase) => {
    const phaseRecord = phase as unknown as Record<string, unknown> & {
      subPhases?: Array<Record<string, unknown>>;
    };
    (phaseRecord.subPhases ?? []).forEach((subPhase) => {
      const subPhaseSteps = Array.isArray(subPhase.steps)
        ? (subPhase.steps as Array<Record<string, unknown>>)
        : [];
      subPhaseSteps.forEach((step) => {
        if (typeof step.id === "string" && step.id.length > 0) {
          ids.add(step.id);
        }
      });
    });
  });

  return ids;
}

function createDraftStepId(existingIds: Set<string>): string {
  const base = `step-${Date.now()}`;
  if (!existingIds.has(base)) {
    return base;
  }

  let suffix = 1;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function buildDraftAfterStepAdd(
  draft: StrategyFlowDocument,
  payload: {
    subPhaseId: string;
    phaseId?: string;
    insertAfterStepId?: string;
    title: string;
    description?: string;
  },
): StrategyFlowDocument {
  const { subPhaseId, phaseId, insertAfterStepId, title, description } =
    payload;
  const normalizedTitle = title.trim();
  if (!normalizedTitle) {
    throw new Error("Step title is required");
  }

  const existingStepIds = collectAllDraftStepIds(draft);
  const nextStepId = createDraftStepId(existingStepIds);
  const normalizedDescription = description?.trim() ?? "";

  let matchedPhaseId: string | null = null;
  let nextStepOrderWithinSubPhase = 1;

  const nextPhases = (draft.phases ?? []).map((phase) => {
    const phaseRecord = phase as unknown as Record<string, unknown> & {
      subPhases?: Array<Record<string, unknown>>;
    };
    const subPhases = Array.isArray(phaseRecord.subPhases)
      ? phaseRecord.subPhases
      : [];

    let phaseHasTargetSubPhase = false;

    const nextSubPhases = subPhases.map((subPhase) => {
      if ((subPhase.id as string | undefined) !== subPhaseId) {
        return subPhase;
      }

      phaseHasTargetSubPhase = true;
      matchedPhaseId = (phase.id as string) ?? phaseId ?? null;

      const currentSteps = Array.isArray(subPhase.steps)
        ? (subPhase.steps as Array<Record<string, unknown>>)
        : [];
      const anchorIndex = insertAfterStepId
        ? currentSteps.findIndex((step) => step.id === insertAfterStepId)
        : -1;
      const insertAtIndex =
        anchorIndex >= 0 ? anchorIndex + 1 : currentSteps.length;
      nextStepOrderWithinSubPhase = insertAtIndex + 1;

      const newStep = {
        id: nextStepId,
        title: normalizedTitle,
        description: normalizedDescription,
        phaseId: matchedPhaseId ?? phaseId,
        subPhaseId,
        order: nextStepOrderWithinSubPhase,
      } as unknown as StrategyFlowStep;

      const reorderedSteps = [
        ...currentSteps.slice(0, insertAtIndex),
        newStep,
        ...currentSteps.slice(insertAtIndex),
      ].map((step, index) => ({
        ...step,
        order: index + 1,
      }));

      return {
        ...subPhase,
        steps: reorderedSteps,
      };
    });

    if (!phaseHasTargetSubPhase) {
      return phase;
    }

    return {
      ...phase,
      subPhases: nextSubPhases,
    };
  });

  if (!matchedPhaseId) {
    throw new Error(`Sub-phase not found: ${subPhaseId}`);
  }

  const flatSteps = Array.isArray(draft.steps) ? draft.steps : [];
  const nextFlatStep = {
    id: nextStepId,
    phaseId: matchedPhaseId,
    parentStepId: null,
    title: normalizedTitle,
    description: normalizedDescription,
    order: nextStepOrderWithinSubPhase,
    status: "pending",
    stepType: "task",
    definitionStatus: "draft",
    subPhaseId,
  };

  const anchorFlatIndex = insertAfterStepId
    ? flatSteps.findIndex((step) => step.id === insertAfterStepId)
    : -1;
  const lastSubPhaseFlatIndex = flatSteps.reduce((lastIndex, step, index) => {
    const stepSubPhaseId = (step as Record<string, unknown>).subPhaseId;
    return stepSubPhaseId === subPhaseId ? index : lastIndex;
  }, -1);
  const flatInsertIndex =
    anchorFlatIndex >= 0
      ? anchorFlatIndex + 1
      : lastSubPhaseFlatIndex >= 0
        ? lastSubPhaseFlatIndex + 1
        : flatSteps.length;

  const nextFlatSteps = [
    ...flatSteps.slice(0, flatInsertIndex),
    nextFlatStep,
    ...flatSteps.slice(flatInsertIndex),
  ].map((step, index) => ({
    ...step,
    order: index + 1,
  }));

  return {
    ...draft,
    phases: nextPhases,
    steps: nextFlatSteps as unknown as typeof draft.steps,
  };
}

function buildDraftPayloadForNewlyAddedSteps(
  previousDraft: StrategyFlowDocument,
  nextDraft: StrategyFlowDocument,
): StrategyFlowDocument {
  const previousStepIds = new Set<string>(
    (previousDraft.steps ?? [])
      .map((step) => (typeof step.id === "string" ? step.id : null))
      .filter((id): id is string => id !== null),
  );

  const newlyAddedStepIds = new Set<string>(
    (nextDraft.steps ?? [])
      .map((step) => (typeof step.id === "string" ? step.id : null))
      .filter((id): id is string => id !== null)
      .filter((id) => !previousStepIds.has(id)),
  );

  if (newlyAddedStepIds.size === 0) {
    return nextDraft;
  }

  const sanitizeStep = (
    step: Record<string, unknown>,
  ): Record<string, unknown> => ({
    title: (step.title as string) ?? "",
    description: (step.description as string) ?? "",
    phaseId: (step.phaseId as string) ?? "",
    subPhaseId: (step.subPhaseId as string) ?? "",
    order: (step.order as number) ?? 0,
  });

  return {
    ...nextDraft,
    steps: (nextDraft.steps ?? []).map((step) => {
      if (!step || typeof step !== "object") return step;
      if (!newlyAddedStepIds.has(step.id)) return step;
      return sanitizeStep(
        step as Record<string, unknown>,
      ) as unknown as typeof step;
    }),
    phases: (nextDraft.phases ?? []).map((phase) => {
      const phaseRecord = phase as StrategyFlowDocument["phases"][number] & {
        subPhases?: Array<Record<string, unknown>>;
      };

      if (!Array.isArray(phaseRecord.subPhases)) {
        return phase;
      }

      return {
        ...phase,
        subPhases: phaseRecord.subPhases.map((subPhase) => {
          const subPhaseSteps = Array.isArray(subPhase.steps)
            ? (subPhase.steps as Array<Record<string, unknown>>)
            : [];

          return {
            ...subPhase,
            steps: subPhaseSteps.map((step) => {
              const stepId = typeof step.id === "string" ? step.id : null;
              if (!stepId || !newlyAddedStepIds.has(stepId)) {
                return step;
              }
              return sanitizeStep(step);
            }),
          };
        }),
      };
    }),
  };
}

// =============================================================================
// Phase Color System
// =============================================================================

/**
 * 7 phase colors that cycle automatically based on phase index
 */
export const PHASE_COLORS = [
  "#0079D3", // Blue
  "#B28121", // Gold/Brown
  "#6B57C6", // Purple
  "#0099A5", // Teal
  "#DA41AA", // Pink/Magenta
  "#A650DB", // Violet
  "#66859C", // Slate Blue
] as const;

const ICON_FILTER_TRANSITION = "filter 0.2s ease-in-out";
const DUPLICATE_BLOCK_THRESHOLD = 90;

// Duplicate blocking should use top candidate similarity score, not response threshold.
const getTopCandidateSimilarityScore = (
  result:
    | import("../../api/session-api").TemplateDuplicateCheckResult
    | null
    | undefined,
): number => {
  if (
    !result ||
    !Array.isArray(result.candidates) ||
    result.candidates.length === 0
  ) {
    return 0;
  }
  const score = Number(result.candidates[0]?.similarity_score);
  return Number.isFinite(score) ? score : 0;
};

const isDuplicateBlocked = (
  result:
    | import("../../api/session-api").TemplateDuplicateCheckResult
    | null
    | undefined,
): boolean =>
  !!result?.duplicate_found &&
  getTopCandidateSimilarityScore(result) >= DUPLICATE_BLOCK_THRESHOLD;

/**
 * Get phase color by index (cycles through 7 colors)
 */
export function getPhaseColor(phaseIndex: number): string {
  return PHASE_COLORS[phaseIndex % PHASE_COLORS.length];
}

/**
 * Opacity values based on element state and type
 * Based on design spec:
 * - Phase name, selection, icons: 25%
 * - Default stroke: 25%
 * - Phase background: 5%
 * - Activity background: 7%
 * - Selection drop shadow: 20%
 */
type PhaseElementType =
  | "name"
  | "stroke"
  | "background"
  | "activityBackground"
  | "selection";
type PhaseState = "default" | "selected" | "hover" | "completed" | "active";

function getPhaseOpacity(
  elementType: PhaseElementType,
  state: PhaseState = "default",
): number {
  const opacityMap: Record<PhaseElementType, Record<PhaseState, number>> = {
    name: {
      default: 0.25,
      selected: 1,
      hover: 0.4,
      completed: 0.6,
      active: 1,
    },
    stroke: {
      default: 0.25,
      selected: 0.5,
      hover: 0.35,
      completed: 0.4,
      active: 0.5,
    },
    background: {
      default: 0.05,
      selected: 0.04,
      hover: 0.08,
      completed: 0.08,
      active: 0.1,
    },
    activityBackground: {
      default: 0.07,
      selected: 0.15,
      hover: 0.1,
      completed: 0.1,
      active: 0.12,
    },
    selection: {
      default: 0,
      selected: 0.2,
      hover: 0.1,
      completed: 0.05,
      active: 0.15,
    },
  };

  return opacityMap[elementType][state];
}

/**
 * Generate CSS color with opacity from hex color
 */
export function colorWithOpacity(hexColor: string, opacity: number): string {
  // Convert hex to RGB
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/**
 * Get hue rotation filter to convert blue icon to target phase color
 * Base icon is blue (~210°), we calculate rotation needed to reach target color hue
 */
function getIconHueRotation(phaseIndex: number): number {
  // Hue rotations from blue (210°) to each phase color
  const hueRotations = [
    0, // Blue: 210° - 210° = 0°
    -170, // Gold: 40° - 210° = -170°
    50, // Purple: 260° - 210° = 50°
    -30, // Teal: 180° - 210° = -30°
    120, // Magenta: 330° - 210° = 120°
    70, // Violet: 280° - 210° = 70°
    -10, // Slate Blue: 200° - 210° = -10°
  ];
  return hueRotations[phaseIndex % hueRotations.length];
}

function getPhaseIconFilter(phaseIndex: number): string {
  return `hue-rotate(${getIconHueRotation(phaseIndex)}deg)`;
}

/** Convert any hex phase color to the correct CSS hue-rotate filter for icon tinting. */
const PHASE_COLOR_HUE_ROTATION: Record<string, number> = {
  "#0079d3": 0,
  "#b28121": -170,
  "#6b57c6": 50,
  "#0099a5": -30,
  "#da41aa": 120,
  "#a650db": 70,
  "#66859c": -10,
};

function getColorIconFilter(hexColor: string): string {
  const normalized = hexColor.trim().toLowerCase();
  const rotation = PHASE_COLOR_HUE_ROTATION[normalized];
  if (typeof rotation === "number") {
    return `hue-rotate(${rotation}deg)`;
  }
  // Fallback: approximate hue rotation by parsing the color
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let hue = 0;
  if (max !== min) {
    const d = max - min;
    if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) hue = ((b - r) / d + 2) * 60;
    else hue = ((r - g) / d + 4) * 60;
  }
  // Base icon is blue at ~210°, rotate to target hue
  return `hue-rotate(${Math.round(hue - 210)}deg)`;
}

function getPhaseIconStyle(phaseIndex: number): React.CSSProperties {
  return {
    filter: getPhaseIconFilter(phaseIndex),
    transition: ICON_FILTER_TRANSITION,
  };
}

/**
 * Get all phase styling based on index and state
 */
interface PhaseStyles {
  primaryColor: string;
  nameColor: string;
  strokeColor: string;
  backgroundColor: string;
  activityBackgroundColor: string;
  selectionShadow: string;
}

function getPhaseStyles(
  phaseIndex: number,
  state: PhaseState = "default",
  explicitColor?: string,
): PhaseStyles {
  const primaryColor = explicitColor ?? getPhaseColor(phaseIndex);

  return {
    primaryColor,
    nameColor: colorWithOpacity(primaryColor, getPhaseOpacity("name", state)),
    strokeColor: colorWithOpacity(
      primaryColor,
      getPhaseOpacity("stroke", state),
    ),
    backgroundColor: colorWithOpacity(
      primaryColor,
      getPhaseOpacity("background", state),
    ),
    activityBackgroundColor: colorWithOpacity(
      primaryColor,
      getPhaseOpacity("activityBackground", state),
    ),
    selectionShadow:
      state === "selected"
        ? `0 4px 12px ${colorWithOpacity(primaryColor, getPhaseOpacity("selection", state))}`
        : "none",
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

function countActivities(phase: StrategyFlowPhase): number {
  let count = 0;
  phase.subPhases?.forEach((subPhase) => {
    count += subPhase.steps?.length ?? 0;
  });
  return count;
}

function extractDisplayText(value: unknown, depth = 0): string | null {
  if (depth > 4 || value == null) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const text = extractDisplayText(item, depth + 1);
      if (text) return text;
    }
    return null;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const preferredKeys = ["title", "name", "label", "text", "value"];

    for (const key of preferredKeys) {
      const text = extractDisplayText(record[key], depth + 1);
      if (text) return text;
    }

    for (const key of Object.keys(record)) {
      const text = extractDisplayText(record[key], depth + 1);
      if (text) return text;
    }
  }

  return null;
}

function resolveSubPhaseDisplayTitle(subPhase: StrategyFlowSubPhase): string {
  // Prefer explicit sub-phase title from API payload.
  const rawSubPhase = subPhase as unknown as Record<string, unknown>;
  const subPhaseTitleCandidates = [
    rawSubPhase.title,
    rawSubPhase.subPhaseTitle,
    rawSubPhase.sub_phase_title,
    rawSubPhase.subPhase,
    rawSubPhase.sub_phase,
    rawSubPhase.name,
    rawSubPhase.label,
  ];

  const resolvedSubPhaseTitle = subPhaseTitleCandidates
    .map((candidate) => extractDisplayText(candidate))
    .find((candidate) => candidate != null);

  if (resolvedSubPhaseTitle) {
    return resolvedSubPhaseTitle;
  }

  // As a last resort, derive from the first step title.
  if (subPhase.steps && subPhase.steps.length > 0) {
    const firstStepTitle = extractDisplayText(subPhase.steps[0].title);
    if (firstStepTitle) {
      return firstStepTitle;
    }
  }

  return subPhase.title || "Sub Phase";
}

function hasPrimaryAgentMapping(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;

  const record = value as Record<string, unknown>;

  const hasAnyNonEmptyString = (
    source: Record<string, unknown>,
    keys: string[],
  ): boolean => {
    return keys.some(
      (key) => typeof source[key] === "string" && source[key].trim().length > 0,
    );
  };

  const hasAgentLikeValue = (candidate: unknown): boolean => {
    if (!candidate) return false;
    if (typeof candidate === "string") return candidate.trim().length > 0;
    if (typeof candidate !== "object") return false;

    const candidateRecord = candidate as Record<string, unknown>;

    if (
      hasAnyNonEmptyString(candidateRecord, [
        "agentId",
        "agent_id",
        "id",
        "primaryAgentId",
        "primary_agent_id",
        "stepAgentId",
        "agentName",
        "agent_name",
        "name",
        "primaryAgentName",
        "primary_agent_name",
      ])
    ) {
      return true;
    }

    const nestedAgent = candidateRecord.agent;
    if (nestedAgent && typeof nestedAgent === "object") {
      return hasAgentLikeValue(nestedAgent);
    }

    return false;
  };

  if (
    hasAnyNonEmptyString(record, [
      "primaryAgentId",
      "primary_agent_id",
      "primaryAgentName",
      "primary_agent_name",
      "stepAgentId",
      "agentId",
      "agent_id",
      "agentName",
      "agent_name",
    ])
  ) {
    return true;
  }

  if (hasAgentLikeValue(record.primaryAgent ?? record.primary_agent)) {
    return true;
  }

  const parseAgentMatches = (
    source: unknown,
  ): Record<string, unknown> | null => {
    if (!source) return null;
    if (typeof source === "string") {
      try {
        const parsed = JSON.parse(source);
        return parsed && typeof parsed === "object"
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return typeof source === "object"
      ? (source as Record<string, unknown>)
      : null;
  };

  const agentMatches = parseAgentMatches(
    record.agent_matches ?? record.agentMatches,
  );
  if (agentMatches) {
    if (
      hasAgentLikeValue(agentMatches.primaryAgent ?? agentMatches.primary_agent)
    ) {
      return true;
    }

    if (
      hasAnyNonEmptyString(agentMatches, [
        "primaryAgentId",
        "primary_agent_id",
        "primaryAgentName",
        "primary_agent_name",
        "agentId",
        "agent_id",
        "agentName",
        "agent_name",
      ])
    ) {
      return true;
    }
  }

  if (record.agent) {
    return hasAgentLikeValue(record.agent);
  }

  return false;
}

function countAgents(phase: StrategyFlowPhase): number {
  let mappedPrimaryAgentsCount = 0;

  phase.subPhases?.forEach((subPhase) => {
    subPhase.steps?.forEach((step) => {
      const stepHasPrimaryAgent = hasPrimaryAgentMapping(step);
      const subSteps = step.subSteps ?? [];

      if (step.stepType === "container" && subSteps.length > 0) {
        subSteps.forEach((subStep) => {
          if (hasPrimaryAgentMapping(subStep) || stepHasPrimaryAgent) {
            mappedPrimaryAgentsCount += 1;
          }
        });
        return;
      }

      if (stepHasPrimaryAgent) {
        mappedPrimaryAgentsCount += 1;
      }
    });
  });

  return mappedPrimaryAgentsCount;
}

interface ExecuteStepsSseResult {
  errorMessage: string | null;
  journeyCompleted: boolean;
}

async function consumeExecuteStepsSse(
  response: Response,
  onHitlRequest: (payload: Record<string, unknown>) => void,
  streamHandlers?: DraftStreamHandlers | null,
  chatSessionId?: string | null,
): Promise<ExecuteStepsSseResult> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    return { errorMessage: null, journeyCompleted: false };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let didFail = false;

  streamHandlers?.startUploadStream();
  let journeyCompleted = false;
  let hitlMcpHandled = false;

  const processLine = (
    line: string,
  ): { errorMessage?: string; done?: boolean } => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return {};

    const data = trimmed.slice(5).trim();
    if (!data || data === "[DONE]") return { done: true };

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(data) as Record<string, unknown>;
    } catch {
      return {};
    }

    const eventType = String(payload.type ?? "");

    if (eventType === "stream_end") return { done: true };

    // Forward `system_generated` events as a global `llm-system-event`.
    // The Run-button path bypasses the Ask-AI useSSE machinery, so without
    // this bridge `StepProgressEffects` never sees `Step: N_started` /
    // `Step: N_completed` / `Step: N_failed` and the step icons never
    // transition from "Ready for Execution" → "Execution in Progress" →
    // "Execution Completed" / "Cannot Be Executed" during a run.
    if (eventType === "system_generated" && payload.metadata) {
      const metadata =
        typeof payload.metadata === "object" && payload.metadata !== null
          ? (payload.metadata as Record<string, unknown>)
          : {};
      window.dispatchEvent(
        new CustomEvent("llm-system-event", {
          detail: {
            ...metadata,
            chatSessionId: chatSessionId ?? undefined,
          },
        }),
      );
      return {};
    }

    // Forward streamed assistant text into the chat panel. The Run-button
    // path bypasses the Ask-AI useSSE machinery, so without this dispatch
    // every `{type:"content"}` chunk from /v1/journeys/execute/step would
    // be silently dropped. `useSession` listens for this event and lazily
    // creates a single streaming assistant bubble that gets appended to.
    if (eventType === "content") {
      const content =
        typeof payload.content === "string" ? payload.content : "";
      if (content) {
        window.dispatchEvent(
          new CustomEvent("journey-execute-content", {
            detail: { content },
          }),
        );
      }
      return {};
    }

    if (eventType === "hitl-mcp-ui") {
      hitlMcpHandled = true;
      onHitlRequest(payload);
      return {};
    }

    if (eventType === "mcp-ui") {
      const content =
        typeof payload.content === "string" ? payload.content : "";
      let hasHitl = false;
      if (content) {
        try {
          const parsed = JSON.parse(content) as Record<string, unknown>;
          hasHitl = parsed && typeof parsed === "object" && "_hitl" in parsed;
        } catch {
          hasHitl = false;
        }
      }
      if (hasHitl || (payload as Record<string, unknown>).hitl === true) {
        hitlMcpHandled = true;
        onHitlRequest(payload);
        return {};
      }
    }

    if (eventType === "mcp-ui" && payload.placement === "canvas") {
      const content =
        typeof payload.content === "string" ? payload.content : null;
      if (content) {
        const meta = {
          step_id:
            typeof payload.step_id === "string"
              ? (payload.step_id as string)
              : null,
          step_name:
            typeof payload.step_name === "string"
              ? (payload.step_name as string)
              : null,
          workflow_id:
            typeof payload.workflow_id === "string"
              ? (payload.workflow_id as string)
              : null,
          kind:
            typeof (payload as Record<string, unknown>).kind === "string"
              ? ((payload as Record<string, unknown>).kind as string)
              : null,
        };
        useCanvasStore.getState().push({
          id: `canvas-${Date.now()}`,
          content,
          meta,
        });
      }
      return {};
    }

    // Chat-panel mcp-ui (e.g. the generate-PPT button emitted after journey_run_completed).
    // Dispatch via the same hitl-mcp-message channel that sessionStreaming and the
    // reconnect hook use, so it appears in the chat panel identically to /stream.
    if (eventType === "mcp-ui") {
      const content =
        typeof payload.content === "string" ? payload.content.trim() : "";
      if (content) {
        window.dispatchEvent(
          new CustomEvent("hitl-mcp-message", { detail: { content } }),
        );
      }
      return {};
    }

    // Legacy HITL request fallback — only fire if no hitl-mcp-ui was already handled
    const eventName = String(payload.eventName ?? "").toLowerCase();
    if (eventName === "hitl_request" && !hitlMcpHandled) {
      onHitlRequest(payload);
      return {};
    }

    // Capture flow_name signal for AMS render-mode routing.
    if (eventName === "journey_source") {
      const flowName =
        typeof payload.flow_name === "string"
          ? (payload.flow_name as string)
          : typeof (payload as Record<string, unknown>).flowName === "string"
            ? ((payload as Record<string, unknown>).flowName as string)
            : null;
      if (flowName) {
        useFlowKindStore.getState().setFlowName(flowName);
      }
      return {};
    }

    // Journey completed
    if (
      eventType === "event" &&
      (payload.eventStatus === "journey_run_completed" ||
        (payload.data as Record<string, unknown> | undefined)?.status ===
          "completed")
    ) {
      journeyCompleted = true;
      return {};
    }

    // Journey paused — treat as a non-error terminal-like state for the current stream segment.
    // The stream will remain open; the UI transitions based on the llm-system-event dispatched
    // by the system_generated branch above.
    if (eventType === "event" && payload.eventStatus === "journey_run_paused") {
      // Not a completion, not an error — stream stays open awaiting resume.
      return {};
    }

    // Execute error
    if (eventType === "error") {
      const metadata = payload.metadata as Record<string, unknown> | undefined;
      if (metadata?.event === "execute_steps_error") {
        const msg = String(metadata.message ?? "").trim();
        return { errorMessage: msg || "Unable to run selected steps." };
      }
    }

    return {};
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffered += decoder.decode(value, { stream: true });
      const lines = buffered.split(/\r?\n/);
      buffered = lines.pop() ?? "";

      for (const line of lines) {
        const result = processLine(line);
        if (result.errorMessage) {
          try {
            await reader.cancel();
          } catch {
            /* ignore */
          }
          return { errorMessage: result.errorMessage, journeyCompleted };
        }
        if (result.done) {
          return { errorMessage: null, journeyCompleted };
        }
      }
    }

    if (buffered) {
      const result = processLine(buffered);
      if (result.errorMessage)
        return { errorMessage: result.errorMessage, journeyCompleted };
    }

    return { errorMessage: null, journeyCompleted };
  } catch {
    didFail = true;
    return { errorMessage: null, journeyCompleted: false };
  } finally {
    if (didFail) {
      streamHandlers?.failUploadStream();
    } else {
      streamHandlers?.clearUploadStreaming();
    }
    reader.releaseLock();
    // Always finalize the chat-panel streaming bubble (success, error, or
    // cancel) so the user never sees a perpetually-streaming message after
    // the SSE connection terminates. Also notify canvas to remount/unfreeze.
    window.dispatchEvent(new CustomEvent("journey-execute-stream-end"));
  }
}

// =============================================================================
// Step menu context — only one Run/Edit/Configure dropdown open at a time
// =============================================================================

interface StepMenuContextValue {
  openMenuKey: string | null;
  setOpenMenuKey: (key: string | null) => void;
}

const StepMenuContext = createContext<StepMenuContextValue>({
  openMenuKey: null,
  setOpenMenuKey: () => {},
});

function useStepMenu(menuKey: string) {
  const { openMenuKey, setOpenMenuKey } = useContext(StepMenuContext);
  const isOpen = openMenuKey === menuKey;

  const toggle = useCallback(() => {
    setOpenMenuKey(isOpen ? null : menuKey);
  }, [isOpen, menuKey, setOpenMenuKey]);

  const close = useCallback(() => {
    setOpenMenuKey(null);
  }, [setOpenMenuKey]);

  return { isOpen, toggle, close };
}

// =============================================================================
// Step Context Menu Component
// =============================================================================

interface StepContextMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onAction: (action: string) => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
}

const StepContextMenu: React.FC<StepContextMenuProps> = ({
  isOpen,
  onClose,
  onAction,
  triggerRef,
}) => {
  const { t: tTooltip } = useTranslation("tooltips");
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState({
    top: 0,
    left: 0,
    openUp: false,
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    };

    const updatePosition = () => {
      if (triggerRef.current && isOpen) {
        const triggerRect = triggerRef.current.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const menuHeight = 280; // Approximate menu height
        const spaceBelow = viewportHeight - triggerRect.bottom;
        const openUp = spaceBelow < menuHeight && triggerRect.top > menuHeight;

        setMenuPosition({
          top: openUp ? triggerRect.top - menuHeight : triggerRect.bottom + 4,
          left: triggerRect.right - 180, // Menu width is 180px, align right edge
          openUp,
        });
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      updatePosition();
      window.addEventListener("scroll", updatePosition, true);
      window.addEventListener("resize", updatePosition);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const menuItems = [
    { id: "run", label: tTooltip("journey?.runs"), enabled: true },
    { id: "configure", label: "Configure", enabled: true },
    { id: "duplicate", label: "Duplicate", enabled: false },
    { id: "add-sub-activity", label: "Add Sub-Activity", enabled: false },
    { id: "edit", label: "Edit", enabled: true },
    { id: "delete", label: "Delete", enabled: true },
  ];

  return createPortal(
    <div
      ref={menuRef}
      className="fixed z-[9999] bg-[var(--color-bg-default)] rounded-lg shadow-lg border border-[var(--color-border-default)] py-1 min-w-[180px]"
      style={{
        top: menuPosition.top,
        left: Math.max(8, menuPosition.left), // Ensure doesn't go off-screen left
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {menuItems.map((item) => (
        <button
          key={item.id}
          className={`w-full flex items-center px-4 py-2.5 text-sm transition-colors text-left ${item.enabled ? "text-[var(--color-text-default)] hover:bg-[var(--color-bg-hover)]" : "text-[var(--color-text-muted)] cursor-not-allowed opacity-60"}`}
          disabled={!item.enabled}
          aria-disabled={!item.enabled}
          onClick={(e) => {
            e.stopPropagation();
            if (!item.enabled) {
              return;
            }
            onAction(item.id);
            onClose();
          }}
        >
          <span>{item.label}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
};

interface StepAddDropdownProps {
  onAddActivity?: () => void;
  onAddSubActivity: () => void;
  primaryColor?: string;
  /**
   * When true, "+" stays openable but "Add Activity" is disabled
   * (same visual treatment as Add Sub-Activity). Used for template/read-only,
   * mid-execution, collab, and successfully completed steps.
   */
  disabled?: boolean;
}

const StepAddDropdown: React.FC<StepAddDropdownProps> = ({
  onAddActivity,
  onAddSubActivity: _onAddSubActivity,
  primaryColor = "var(--color-primary)",
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const updatePosition = () => {
      if (!addButtonRef.current) return;
      const triggerRect = addButtonRef.current.getBoundingClientRect();
      const menuWidth = 144;
      const left = Math.max(
        8,
        Math.min(triggerRect.left, window.innerWidth - menuWidth - 8),
      );
      setMenuPosition({
        top: triggerRect.bottom + 2,
        left,
      });
    };

    const handleScrollClose = () => {
      setIsOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    updatePosition();
    window.addEventListener("scroll", handleScrollClose, true);
    window.addEventListener("resize", updatePosition);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("scroll", handleScrollClose, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <AppTooltip content="Add">
        <button
          ref={addButtonRef}
          className="w-6 h-6 bg-[var(--color-bg-white)] rounded-[4px] flex items-center justify-center shadow-md z-20 opacity-100"
          style={{ color: primaryColor, border: `1px solid ${primaryColor}` }}
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => !prev);
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 2.25V9.75M2.25 6H9.75"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </AppTooltip>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed w-36 h-16 bg-[var(--color-bg-default)] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-[var(--color-border-default)] p-1 z-[10000]"
            style={{ top: menuPosition.top, left: menuPosition.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-28 h-14 justify-start pl-2">
              <button
                type="button"
                disabled={disabled}
                aria-disabled={disabled}
                title={
                  disabled
                    ? "Cannot add activity in the current journey state"
                    : undefined
                }
                onClick={() => {
                  if (disabled) return;
                  onAddActivity?.();
                  setIsOpen(false);
                }}
                className={`text-xs font-normal font-['Graphik'] leading-7 ${
                  disabled
                    ? "text-[var(--color-text-muted)] cursor-not-allowed opacity-60"
                    : "text-[var(--color-text-default)]"
                }`}
              >
                Add Activity
              </button>
              <div className="text-[var(--color-text-muted)] text-xs font-medium font-['Graphik'] leading-7">
                Add Sub-Activity
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

// =============================================================================
// Step Status Badge Component (matches DiagramStepNode / HierarchicalJourneyFlowMode badges)
// =============================================================================

const STEP_BADGE_ICON_SIZE = 10;

const StepStatusBadge: React.FC<{
  status?: string;
  definitionStatus?: string;
  hasAgent?: boolean;
}> = ({ status, definitionStatus }) => {
  const ns = typeof status === "string" ? status.trim().toLowerCase() : "";
  const nds =
    typeof definitionStatus === "string"
      ? definitionStatus.trim().toLowerCase()
      : "";

  const isCompleted = ns === "completed";
  const isInProgress =
    ns === "active" ||
    ns === "running" ||
    ns === "in_progress" ||
    ns === "started";
  const isReady = ns === "ready" || ns === "pending";
  const isReview = ns === "review";
  const isUnderReview = ns === "under_review" || ns === "under review";
  const isFailed = ns === "failed" || (ns.length > 0 && ns.endsWith("_failed"));
  const isDraft = nds === "draft";
  const isDefined = nds === "defined";

  let badge: {
    bg: string;
    color: string;
    label: string;
    icon: React.ReactNode;
  } | null = null;

  if (isCompleted && !isFailed) {
    badge = {
      bg: "var(--color-journey-badge-completed)",
      color: "var(--color-white)",
      label: "Execution Completed",
      icon: <MdCheck size={STEP_BADGE_ICON_SIZE} />,
    };
  } else if (isFailed) {
    badge = {
      bg: "var(--color-journey-badge-failed)",
      color: "var(--color-white)",
      label: "Cannot Be Executed",
      icon: (
        <img
          src={xCloseIcon}
          alt=""
          width={STEP_BADGE_ICON_SIZE}
          height={STEP_BADGE_ICON_SIZE}
          className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
        />
      ),
    };
  } else if (isInProgress) {
    badge = {
      bg: "var(--color-journey-badge-in-progress)",
      color: "var(--color-white)",
      label: "Execution in Progress",
      icon: <MdOutlineRefresh size={STEP_BADGE_ICON_SIZE} />,
    };
  } else if (isReady) {
    badge = {
      bg: "var(--color-journey-badge-ready)",
      color: "var(--color-white)",
      label: "Ready for Execution",
      icon: (
        <img
          src={readyForExecutionIcon}
          alt=""
          width={STEP_BADGE_ICON_SIZE}
          height={STEP_BADGE_ICON_SIZE}
          className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
        />
      ),
    };
  } else if (isReview) {
    badge = {
      bg: "var(--color-error, #dc2626)",
      color: "var(--color-white)",
      label: "Agent Missing",
      icon: (
        <img
          src={agentIcon}
          alt=""
          width={STEP_BADGE_ICON_SIZE}
          height={STEP_BADGE_ICON_SIZE}
          className="journey-flow-step-node__badge-icon"
        />
      ),
    };
  } else if (isUnderReview) {
    badge = {
      bg: "var(--color-journey-badge-under-review)",
      color: "var(--color-white)",
      label: "Under Review",
      icon: (
        <img
          src={reviewIcon}
          alt=""
          width={STEP_BADGE_ICON_SIZE}
          height={STEP_BADGE_ICON_SIZE}
          className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
        />
      ),
    };
  } else if (isDraft) {
    badge = {
      bg: "var(--color-journey-badge-draft)",
      color: "var(--color-white)",
      label: "Draft Step",
      icon: (
        <img
          src={draftIcon}
          alt=""
          width={STEP_BADGE_ICON_SIZE}
          height={STEP_BADGE_ICON_SIZE}
          className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
        />
      ),
    };
  } else if (isDefined) {
    badge = {
      bg: "var(--color-journey-badge-defined)",
      color: "var(--color-white)",
      label: "Defined Step",
      icon: (
        <img
          src={definedIcon}
          alt=""
          width={STEP_BADGE_ICON_SIZE}
          height={STEP_BADGE_ICON_SIZE}
          className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
        />
      ),
    };
  } else {
    badge = {
      bg: "var(--color-border-default, #e5e7eb)",
      color: "var(--color-text-secondary, #6b7280)",
      label: "Info",
      icon: <MdInfo size={STEP_BADGE_ICON_SIZE} />,
    };
  }

  return (
    <div
      className="journey-flow-step-node__badge"
      style={{ top: -6, right: -6, background: badge.bg, color: badge.color }}
      aria-label={badge.label}
    >
      <span className="journey-flow-step-node__badge-tooltip">
        {badge.label}
      </span>
      {badge.icon}
    </div>
  );
};

interface SubStepRowProps {
  subStep: StrategyFlowSubStep;
  step: StrategyFlowStep;
  isSelected: boolean;
  phaseStyles: ReturnType<typeof getPhaseStyles>;
  onSelect: () => void;
  onMenuAction: (action: string, subStep: StrategyFlowSubStep) => void;
  menuTriggerRef: (el: HTMLButtonElement | null) => void;
  getMenuRef: (subStepId: string) => React.RefObject<HTMLButtonElement>;
}

const SubStepRow: React.FC<SubStepRowProps> = ({
  subStep,
  isSelected,
  phaseStyles,
  onSelect,
  onMenuAction,
  menuTriggerRef,
  getMenuRef,
}) => {
  const {
    isOpen: isSubStepMenuOpen,
    toggle: toggleSubStepMenu,
    close: closeSubStepMenu,
  } = useStepMenu(`substep:${subStep.id}`);

  return (
    <div className="relative flex items-center pl-4">
      <div
        className="absolute left-0 top-1/2 w-4 h-0.5"
        style={{ backgroundColor: phaseStyles.strokeColor }}
      />

      <div
        className="relative flex-1 flex items-center gap-2 py-2 px-3 rounded cursor-pointer transition-colors min-w-0"
        style={{
          backgroundColor: isSelected
            ? "var(--color-bg-default)"
            : phaseStyles.activityBackgroundColor,
          border: `1px solid ${phaseStyles.strokeColor}`,
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <MdExpandMore
          style={{ color: phaseStyles.primaryColor }}
          className="shrink-0"
          size={16}
        />
        <AppTooltip content={subStep.title} wrapperClassName="flex-1 min-w-0">
          <span
            className="text-sm font-medium truncate block min-w-0"
            style={{ color: phaseStyles.primaryColor }}
          >
            {subStep.title}
          </span>
        </AppTooltip>

        {!useContext(TemplatePreviewContext) && (
          <>
            <button
              ref={menuTriggerRef}
              className="p-1 rounded hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                toggleSubStepMenu();
              }}
            >
              <img
                src={img("journey-vertical.svg")}
                alt=""
                className="w-4 h-4"
              />
            </button>
            <StepContextMenu
              isOpen={isSubStepMenuOpen}
              onClose={closeSubStepMenu}
              onAction={(action) => onMenuAction(action, subStep)}
              triggerRef={getMenuRef(subStep.id)}
            />
          </>
        )}
      </div>
    </div>
  );
};

// =============================================================================
// Step Item Component (Expandable with SubSteps)
// =============================================================================

const StepItem: React.FC<StepItemProps> = ({
  step,
  subPhase,
  phase,
  phaseIndex,
  isTaskFocused = false,
  isMarqueeSelected = false,
  isInGroupSelection = false,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  onAddStep,
  onRunStep,
  liveStatusByStepId,
  isAddActivityDisabled = false,
}) => {
  const isTemplatePreview = useContext(TemplatePreviewContext);
  const { t: tJourney } = useTranslation("journey");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isStepSelected, setIsStepSelected] = useState(false);
  const [isStepHovered, setIsStepHovered] = useState(false);
  const [isStepFocused, setIsStepFocused] = useState(false);
  const stepMenuKey = `step:${step.id}`;
  const {
    isOpen: isMenuOpen,
    toggle: toggleStepMenu,
    close: closeStepMenu,
  } = useStepMenu(stepMenuKey);
  const [selectedSubStepId, setSelectedSubStepId] = useState<string | null>(
    null,
  );
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const subStepMenuRefs = useRef<Map<string, HTMLButtonElement | null>>(
    new Map(),
  );
  const stepContainerRef = useRef<HTMLDivElement>(null);

  const subStepsCount = 0; // No subSteps in V2.5 structure
  const hasSubSteps = false;

  // Resolve live execution status (overrides static status during execution)
  const stepStatus =
    typeof step.status === "string" && step.status.trim().length > 0
      ? step.status
      : "pending";
  const effectiveStatusRaw = liveStatusByStepId.get(step.id) ?? stepStatus;
  const effectiveStatus =
    typeof effectiveStatusRaw === "string"
      ? effectiveStatusRaw.trim().toLowerCase()
      : "pending";
  // US 1101: after successful completion, keep "+" but disable "Add Activity" in the menu.
  const isStepCompleted = effectiveStatus === "completed";
  const definitionStatus =
    ((step as Record<string, unknown>).definition_status as
      | string
      | undefined) ??
    ((step as Record<string, unknown>).definitionStatus as string | undefined);
  const hasAgent = Boolean(step.agent?.name);

  const statusText =
    effectiveStatus === "active" || effectiveStatus === "running"
      ? tJourney("hierarchy?.inProgress")
      : effectiveStatus === "completed"
        ? tJourney("hierarchy?.completed")
        : tJourney("hierarchy?.yetToStart");

  const phaseState: PhaseState =
    effectiveStatus === "completed"
      ? "completed"
      : effectiveStatus === "active" || effectiveStatus === "running"
        ? "active"
        : "default";
  const phaseStyles = useMemo(
    () => getPhaseStyles(phaseIndex, phaseState),
    [phaseIndex, phaseState],
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        stepContainerRef.current &&
        !stepContainerRef.current.contains(event.target as Node)
      ) {
        setIsStepSelected(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (plusHoverTimeoutRef.current) {
        clearTimeout(plusHoverTimeoutRef.current);
      }
    };
  }, []);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsStepSelected(true);
    if (hasSubSteps) {
      setIsExpanded(!isExpanded);
    }
  };

  const handleStepClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsStepSelected(true);
    onStepClick?.(step, subPhase, phase);
  };

  // Local sub-steps added by the user in this session
  const [localSubSteps, setLocalSubSteps] = useState<
    Array<{ id: string; title: string; description: string }>
  >([]);

  // State to track if Add Activity input is open for this step
  const [showAddActivityInput, setShowAddActivityInput] = useState(false);
  const [showPlusOnHover, setShowPlusOnHover] = useState(false);
  const plusHoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleAddActivity = useCallback(() => {
    setIsExpanded(false);
    setShowAddActivityInput(true);
    if (plusHoverTimeoutRef.current) {
      clearTimeout(plusHoverTimeoutRef.current);
    }
    setShowPlusOnHover(false);
  }, []);

  const handleSaveActivity = useCallback(
    async (title: string, description: string) => {
      const nextTitle = title || "";
      const nextDescription = description || "";

      if (onAddStep) {
        setShowAddActivityInput(false);
        setShowPlusOnHover(false);
        await onAddStep(subPhase, phase, step, nextTitle, nextDescription);
        return;
      }

      const newItem = {
        id: `local-substep-${Date.now()}`,
        title: nextTitle,
        description: nextDescription,
      };
      setLocalSubSteps((prev) => [...prev, newItem]);
      setShowAddActivityInput(false);
    },
    [onAddStep, subPhase, phase],
  );

  const handleAddSubActivity = useCallback(() => {
    console.log(`Add sub-activity for step: ${step.title}`);
  }, [step.title]);

  const handleMenuAction = useCallback(
    (action: string) => {
      console.log(`Step action: ${action} for step: ${step.title}`);

      if (action === "run") {
        void onRunStep?.(step);
        return;
      }

      if (action === "configure" || action === "edit") {
        onStepClick?.(step, subPhase, phase);
        return;
      }

      if (action === "delete") {
        void onDeleteStep?.(step, subPhase, phase);
      }
    },
    [step, subPhase, phase, onStepClick, onDeleteStep, onRunStep],
  );

  const getSubStepMenuRef = useCallback(
    (subStepId: string) => ({
      current: subStepMenuRefs.current.get(subStepId) ?? null,
    }),
    [],
  );

  const handleSubStepMenuAction = useCallback(
    (action: string, subStep: StrategyFlowSubStep) => {
      console.log(`Sub-step action: ${action} for sub-step: ${subStep.title}`);

      if (action === "configure" || action === "edit") {
        onSubStepClick?.(subStep, step);
        return;
      }

      if (action === "delete") {
        return;
      }
    },
    [onSubStepClick, step],
  );

  const isStepActiveSurface =
    isStepSelected ||
    isStepHovered ||
    isStepFocused ||
    isTaskFocused ||
    isMarqueeSelected;
  const showStepAddButton = isStepSelected || isStepHovered || isStepFocused;
  const selectedStepBorderColor = "#409EFF";
  const selectedStepBackgroundColor =
    "color-mix(in srgb, #409EFF 12%, var(--color-bg-default))";
  // Every selected step gets its own individual blue border
  const stepBorderColor = isMarqueeSelected
    ? selectedStepBorderColor
    : phaseStyles.strokeColor;
  const stepBorderWidth = isMarqueeSelected ? "2px" : "1px";

  // Collapsed state - simple row with expand icon and title
  if (!isExpanded) {
    return (
      <div
        ref={stepContainerRef}
        data-section-step-id={step.id}
        className={`relative ${isStepSelected ? "z-20" : ""}`}
        style={{
          boxShadow: "none",
          borderRadius: "8px",
        }}
      >
        <div
          className="relative flex items-center gap-2 py-2 pl-2 pr-3 rounded cursor-pointer transition-colors"
          style={{
            backgroundColor:
              isMarqueeSelected && !isInGroupSelection
                ? selectedStepBackgroundColor
                : isStepActiveSurface
                  ? "var(--color-bg-white)"
                  : phaseStyles.activityBackgroundColor,
            border: `${stepBorderWidth} solid ${stepBorderColor}`,
          }}
          onClick={handleStepClick}
          onMouseEnter={() => {
            setIsStepHovered(true);
            setShowPlusOnHover(true);
            if (plusHoverTimeoutRef.current) {
              clearTimeout(plusHoverTimeoutRef.current);
            }
          }}
          onMouseLeave={() => {
            setIsStepHovered(false);
            setShowPlusOnHover(false);
            if (plusHoverTimeoutRef.current) {
              clearTimeout(plusHoverTimeoutRef.current);
            }
          }}
          onFocus={() => setIsStepFocused(true)}
          onBlur={() => setIsStepFocused(false)}
          tabIndex={0}
        >
          <StepStatusBadge
            status={effectiveStatus}
            definitionStatus={definitionStatus}
            hasAgent={hasAgent}
          />
          <MdExpandMore
            style={{ color: phaseStyles.primaryColor }}
            className="shrink-0 cursor-pointer"
            size={18}
            onClick={handleToggle}
          />
          <AppTooltip content={step.title} wrapperClassName="flex-1 min-w-0">
            <span className="text-sm font-medium truncate block min-w-0">
              {step.title}
            </span>
          </AppTooltip>

          {!useContext(TemplatePreviewContext) && (
            <div
              className={`flex items-center gap-1 transition-opacity ${isStepHovered || isStepSelected || isStepFocused || isMenuOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={img("journey-move.svg")}
                alt="Move"
                className="w-4 h-4 cursor-grab hover:opacity-80"
                draggable={false}
              />
              <button
                ref={menuTriggerRef}
                className="p-1 rounded hover:bg-[var(--color-bg-subtle)] transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleStepMenu();
                }}
                aria-label="Step actions"
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
              >
                <img
                  src={img("journey-vertical.svg")}
                  alt="More options"
                  className="w-4 h-4"
                />
              </button>
              <StepContextMenu
                isOpen={isMenuOpen}
                onClose={closeStepMenu}
                onAction={handleMenuAction}
                triggerRef={menuTriggerRef}
              />
            </div>
          )}

          {(showStepAddButton || showPlusOnHover) &&
            !showAddActivityInput &&
            !useContext(TemplatePreviewContext) && (
              <div className="absolute -bottom-3 right-3 z-30">
                <StepAddDropdown
                  onAddActivity={handleAddActivity}
                  onAddSubActivity={handleAddSubActivity}
                  primaryColor={phaseStyles.primaryColor}
                  disabled={isAddActivityDisabled || isStepCompleted}
                />
              </div>
            )}
        </div>
        {/* Local saved activities */}
        {localSubSteps.map((item) => (
          <div
            key={item.id}
            className="mt-2 flex items-center gap-2 py-2 px-3 rounded"
            style={{
              backgroundColor: phaseStyles.activityBackgroundColor,
              border: `1px solid ${phaseStyles.strokeColor}`,
            }}
          >
            <MdExpandMore
              style={{ color: phaseStyles.primaryColor }}
              className="shrink-0"
              size={18}
            />
            <AppTooltip content={item.title} wrapperClassName="flex-1 min-w-0">
              <span
                className="text-sm font-medium truncate block min-w-0"
                style={{ color: phaseStyles.primaryColor }}
              >
                {item.title}
              </span>
            </AppTooltip>
          </div>
        ))}

        {/* Show Sub-Activity input UI below this step if Add Activity was clicked */}
        {showAddActivityInput && (
          <div className="mt-4">
            <SubActivityInput
              onSave={handleSaveActivity}
              onCancel={() => setShowAddActivityInput(false)}
              primaryColor={phaseStyles.primaryColor}
              colorWithOpacityFn={colorWithOpacity}
            />
          </div>
        )}
      </div>
    );
  }

  // Expanded state - card with details + tree connected sub-steps
  return (
    <div
      ref={stepContainerRef}
      data-section-step-id={step.id}
      className={`relative ${isStepSelected ? "z-20" : ""}`}
      style={{
        boxShadow: "none",
        borderRadius: "8px",
      }}
    >
      {/* Step Header Card - Expanded */}
      <div
        className="relative rounded cursor-pointer transition-colors"
        style={{
          backgroundColor:
            isMarqueeSelected && !isInGroupSelection
              ? selectedStepBackgroundColor
              : isStepActiveSurface
                ? "var(--color-bg-white)"
                : phaseStyles.activityBackgroundColor,
          border: `${stepBorderWidth} solid ${stepBorderColor}`,
        }}
        onMouseEnter={() => {
          setIsStepHovered(true);
          setShowPlusOnHover(true);
          if (plusHoverTimeoutRef.current) {
            clearTimeout(plusHoverTimeoutRef.current);
          }
        }}
        onMouseLeave={() => {
          setIsStepHovered(false);
          setShowPlusOnHover(false);
          if (plusHoverTimeoutRef.current) {
            clearTimeout(plusHoverTimeoutRef.current);
          }
        }}
        onFocusCapture={() => setIsStepFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsStepFocused(false);
          }
        }}
        tabIndex={0}
      >
        <StepStatusBadge
          status={effectiveStatus}
          definitionStatus={definitionStatus}
          hasAgent={hasAgent}
        />
        {/* Title row with collapse icon, drag handle and menu */}
        <div
          className="flex items-center gap-2 p-3 pb-0"
          onClick={handleStepClick}
        >
          <MdExpandLess
            style={{ color: phaseStyles.primaryColor }}
            className="shrink-0 cursor-pointer"
            size={18}
            onClick={handleToggle}
          />
          <AppTooltip content={step.title} wrapperClassName="flex-1 min-w-0">
            <span
              className="text-sm font-semibold truncate block min-w-0"
              style={{ color: phaseStyles.primaryColor }}
            >
              {step.title}
            </span>
          </AppTooltip>

          {/* Drag handle and menu */}
          {!useContext(TemplatePreviewContext) && (
            <div
              className={`flex items-center gap-1 transition-opacity ${isStepHovered || isStepSelected || isStepFocused || isMenuOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={img("journey-move.svg")}
                alt="Move"
                className="w-4 h-4 cursor-grab hover:opacity-80"
                draggable={false}
              />
              <button
                ref={menuTriggerRef}
                className="p-1 rounded hover:bg-[var(--color-bg-subtle)] transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleStepMenu();
                }}
                aria-label="Step actions"
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
              >
                <img
                  src={img("journey-vertical.svg")}
                  alt="More options"
                  className="w-4 h-4"
                />
              </button>
              <StepContextMenu
                isOpen={isMenuOpen}
                onClose={closeStepMenu}
                onAction={handleMenuAction}
                triggerRef={menuTriggerRef}
              />
            </div>
          )}
        </div>

        {/* Description */}
        {step.description && (
          <p className="text-xs text-[var(--color-text-muted)] px-3 pt-1 line-clamp-2">
            {step.description}
          </p>
        )}

        {/* Stats row */}
        <div className="flex items-center gap-3 text-xs text-[var(--color-text-muted)] p-3 pt-2">
          <span className="flex items-center gap-1.5">
            <img
              src={img("journey-hierarchy.svg")}
              alt="Steps"
              className="w-3.5 h-3.5"
              style={getPhaseIconStyle(phaseIndex)}
            />
            <span style={{ color: phaseStyles.primaryColor }}>
              {subStepsCount}
            </span>{" "}
            Steps
          </span>
          {!useContext(TemplatePreviewContext) && (
            <>
              <span className="text-[var(--color-text-muted)]">|</span>
              <span className="flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: "#C3D3D5" }}
                />
                {statusText}
              </span>
            </>
          )}
        </div>

        {(showStepAddButton || showPlusOnHover) &&
          !showAddActivityInput &&
          !useContext(TemplatePreviewContext) && (
            <div className="absolute -bottom-3 right-3 z-30">
              <StepAddDropdown
                onAddActivity={handleAddActivity}
                onAddSubActivity={handleAddSubActivity}
                primaryColor={phaseStyles.primaryColor}
                disabled={isAddActivityDisabled || isStepCompleted}
              />
            </div>
          )}
      </div>

      {showAddActivityInput && (
        <div className="mt-4 ml-4">
          <SubActivityInput
            onSave={handleSaveActivity}
            onCancel={() => setShowAddActivityInput(false)}
            primaryColor={phaseStyles.primaryColor}
            colorWithOpacityFn={colorWithOpacity}
          />
        </div>
      )}

      {/* SubSteps with tree connectors */}
      {(hasSubSteps || localSubSteps.length > 0) && (
        <div className="relative ml-4 mt-0 pt-6">
          {/* Vertical connector line - from top to last item center */}
          <div
            className="absolute left-0 top-0 w-0.5"
            style={{
              backgroundColor: phaseStyles.strokeColor,
              height: `calc(100% - 20px)`,
            }}
          />

          <div className="space-y-6 pt-2">
            {step.subSteps?.map((subStep) => (
              <SubStepRow
                key={subStep.id}
                subStep={subStep}
                step={step}
                isSelected={selectedSubStepId === subStep.id}
                phaseStyles={phaseStyles}
                onSelect={() => {
                  setSelectedSubStepId(subStep.id);
                  onSubStepClick?.(subStep, step);
                }}
                onMenuAction={handleSubStepMenuAction}
                menuTriggerRef={(el) => {
                  if (el) subStepMenuRefs.current.set(subStep.id, el);
                }}
                getMenuRef={getSubStepMenuRef}
              />
            ))}
            {/* Locally added activities */}
            {localSubSteps.map((item) => (
              <div key={item.id} className="relative flex items-center pl-4">
                <div
                  className="absolute left-0 top-1/2 w-4 h-0.5"
                  style={{ backgroundColor: phaseStyles.strokeColor }}
                />
                <div
                  className="relative flex-1 flex items-center gap-2 py-2 px-3 rounded cursor-pointer transition-colors min-w-0"
                  style={{
                    backgroundColor: phaseStyles.activityBackgroundColor,
                    border: `1px solid ${phaseStyles.strokeColor}`,
                  }}
                >
                  <MdExpandMore
                    style={{ color: phaseStyles.primaryColor }}
                    className="shrink-0"
                    size={16}
                  />
                  <AppTooltip
                    content={item.title}
                    wrapperClassName="flex-1 min-w-0"
                  >
                    <span
                      className="text-sm font-medium truncate block min-w-0"
                      style={{ color: phaseStyles.primaryColor }}
                    >
                      {item.title}
                    </span>
                  </AppTooltip>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// SubPhase Card Component
// =============================================================================

const SubPhaseCard: React.FC<SubPhaseCardProps> = ({
  subPhase,
  phase,
  phaseIndex,
  isTaskFocused = false,
  isMarqueeSelected = false,
  focusedStepId,
  selectedStepIds,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  onAddStep,
  onRunStep,
  liveStatusByStepId,
  isAddActivityDisabled = false,
}) => {
  const { t: tJourney } = useTranslation("journey");
  const [isCardFocused, setIsCardFocused] = useState(false);
  const activitiesCount = useMemo(() => {
    return subPhase.steps?.length ?? 0;
  }, [subPhase]);

  const statusText =
    subPhase.status === "active"
      ? tJourney("hierarchy?.inProgress")
      : subPhase.status === "completed"
        ? tJourney("hierarchy?.completed")
        : tJourney("hierarchy?.yetToStart");

  const phaseState: PhaseState =
    subPhase.status === "completed"
      ? "completed"
      : subPhase.status === "active"
        ? "active"
        : "default";
  const phaseStyles = useMemo(
    () => getPhaseStyles(phaseIndex, phaseState),
    [phaseIndex, phaseState],
  );
  const subPhaseDisplayTitle = useMemo(
    () => resolveSubPhaseDisplayTitle(subPhase),
    [subPhase],
  );
  const isActiveFocus = isCardFocused || isTaskFocused || isMarqueeSelected;

  return (
    <div className="relative pt-3" data-section-subphase-id={subPhase.id}>
      {/* SubPhase Badge - positioned on top of the card border */}
      <div className="absolute top-0 left-4 z-10">
        <span
          className="flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded transition-all duration-200"
          style={{
            backgroundColor: isActiveFocus
              ? phaseStyles.primaryColor
              : "var(--color-bg-default)",
            color: isActiveFocus ? "white" : phaseStyles.primaryColor,
            border: `1px solid ${isActiveFocus ? phaseStyles.primaryColor : phaseStyles.strokeColor}`,
          }}
        >
          {tJourney("subPhase?.label", { num: subPhase.order })}
        </span>
      </div>

      {/* SubPhase Card */}
      <div
        className="flex flex-col min-w-[280px] max-w-[280px] rounded overflow-visible p-2"
        tabIndex={0}
        onMouseDown={(event) => {
          event.currentTarget.focus();
        }}
        onFocusCapture={() => setIsCardFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsCardFocused(false);
          }
        }}
        style={{
          backgroundColor: isMarqueeSelected
            ? "color-mix(in srgb, #409EFF 10%, var(--color-bg-default))"
            : "var(--color-bg-default)",
          border: `1px solid ${isActiveFocus ? phaseStyles.primaryColor : phaseStyles.strokeColor}`,
          // Keep border width fixed at 1px to prevent layout shift
          boxShadow: isActiveFocus
            ? `0px 4px 16px 0px ${colorWithOpacity(phaseStyles.primaryColor, 0.22)}`
            : "none",
          transition:
            "box-shadow 0.2s ease-in-out, border-color 0.2s ease-in-out",
          cursor: "pointer",
        }}
      >
        {/* SubPhase Header */}
        <div className="p-4 pt-3">
          <h4 className="text-sm font-medium text-[var(--color-text-default)] mb-1 line-clamp-2">
            {subPhaseDisplayTitle}
          </h4>
          <p className="text-xs text-[var(--color-text-muted)] line-clamp-2">
            {subPhase.description}
          </p>
          <div className="flex items-center gap-2 mt-1 text-xs text-[var(--color-text-muted)]">
            <span className="flex items-center gap-1">
              <img
                src={img("journey-hierarchy.svg")}
                alt={tJourney("hierarchy?.activities")}
                className="w-3 h-3"
                style={getPhaseIconStyle(phaseIndex)}
              />
              {activitiesCount}{" "}
              {tJourney(
                activitiesCount === 1
                  ? "hierarchy?.activity"
                  : "hierarchy?.activities",
              )}
            </span>
            {!useContext(TemplatePreviewContext) && (
              <>
                <span
                  style={{
                    color: colorWithOpacity(phaseStyles.primaryColor, 0.25),
                  }}
                >
                  |
                </span>
                <span className="flex items-center gap-1">
                  <span
                    className="rounded-full"
                    style={{
                      width: "0.5rem",
                      height: "0.5rem",
                      backgroundColor: "#C3D3D5",
                    }}
                  />
                  {statusText}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Steps List - Expandable */}
        <div className="flex-1 p-2 space-y-2 max-h-[400px]">
          {subPhase.steps && subPhase.steps.length > 0 ? (
            (() => {
              // Group consecutive selected steps
              const groups: Array<{
                steps: typeof subPhase.steps;
                isSelected: boolean;
              }> = [];
              let currentGroup: typeof subPhase.steps | null = null;
              let currentGroupSelected = false;

              subPhase.steps.forEach((step) => {
                const isSelected = selectedStepIds?.has(step.id) === true;

                if (currentGroup === null) {
                  currentGroup = [step];
                  currentGroupSelected = isSelected;
                } else if (isSelected === currentGroupSelected) {
                  currentGroup.push(step);
                } else {
                  // Group changed, save current group
                  groups.push({
                    steps: currentGroup,
                    isSelected: currentGroupSelected,
                  });
                  currentGroup = [step];
                  currentGroupSelected = isSelected;
                }
              });

              // Don't forget the last group
              if (currentGroup) {
                groups.push({
                  steps: currentGroup,
                  isSelected: currentGroupSelected,
                });
              }

              return groups.map((group, groupIndex) => {
                if (group.isSelected && group.steps.length > 0) {
                  // Render selected group with wrapper border
                  return (
                    <div
                      key={`group-${groupIndex}`}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      {group.steps.map((step) => (
                        <StepItem
                          key={step.id}
                          step={step}
                          subPhase={subPhase}
                          phase={phase}
                          phaseIndex={phaseIndex}
                          isTaskFocused={
                            isTaskFocused && focusedStepId === step.id
                          }
                          isMarqueeSelected={true}
                          isInGroupSelection={true}
                          onStepClick={onStepClick}
                          onSubStepClick={onSubStepClick}
                          onDeleteStep={onDeleteStep}
                          onAddStep={onAddStep}
                          onRunStep={onRunStep}
                          liveStatusByStepId={liveStatusByStepId}
                          isAddActivityDisabled={isAddActivityDisabled}
                        />
                      ))}
                    </div>
                  );
                } else {
                  // Render non-selected steps individually
                  return (
                    <div
                      key={`group-${groupIndex}`}
                      className="flex flex-col gap-2"
                    >
                      {group.steps.map((step) => (
                        <StepItem
                          key={step.id}
                          step={step}
                          subPhase={subPhase}
                          phase={phase}
                          phaseIndex={phaseIndex}
                          isTaskFocused={
                            isTaskFocused && focusedStepId === step.id
                          }
                          isMarqueeSelected={false}
                          isInGroupSelection={false}
                          onStepClick={onStepClick}
                          onSubStepClick={onSubStepClick}
                          onDeleteStep={onDeleteStep}
                          onAddStep={onAddStep}
                          onRunStep={onRunStep}
                          liveStatusByStepId={liveStatusByStepId}
                          isAddActivityDisabled={isAddActivityDisabled}
                        />
                      ))}
                    </div>
                  );
                }
              });
            })()
          ) : (
            <div className="text-center text-xs text-[var(--color-text-muted)] py-4">
              No activities defined
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// Phase Card Component
// =============================================================================

const PhaseCard: React.FC<PhaseCardProps> = ({
  phase,
  phaseIndex,
  isExpanded,
  isTaskFocused = false,
  focusedSubPhaseId,
  focusedStepId,
  selectedSubPhaseIds,
  selectedStepIds,
  containerRef,
  onToggleExpand,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  onAddStep,
  onRunStep,
  liveStatusByStepId,
  isAddActivityDisabled = false,
}) => {
  const { t: tJourney } = useTranslation("journey");
  const [isCardFocused, setIsCardFocused] = useState(false);
  const activitiesCount = useMemo(() => countActivities(phase), [phase]);
  const agentsCount = useMemo(() => countAgents(phase), [phase]);
  const subPhasesCount = phase.subPhases?.length ?? 0;

  // Determine phase state based on status
  const isActiveFocus = isCardFocused || isTaskFocused;
  const phaseState: PhaseState =
    phase.status === "completed"
      ? "completed"
      : phase.status === "active"
        ? "active"
        : isTaskFocused
          ? "selected"
          : isExpanded
            ? "selected"
            : "default";

  const resolvedPhaseColor =
    typeof phase.color === "string" && phase.color.trim()
      ? phase.color.trim()
      : undefined;
  const phaseStyles = useMemo(
    () => getPhaseStyles(phaseIndex, phaseState, resolvedPhaseColor),
    [phaseIndex, phaseState, resolvedPhaseColor],
  );

  return (
    <div ref={containerRef} className="relative pt-3">
      {/* Phase Badge - positioned on top of the card border */}
      <div className="absolute top-0 left-4 z-10">
        <span
          className="flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded transition-all duration-200"
          style={{
            backgroundColor: isActiveFocus
              ? phaseStyles.primaryColor
              : "var(--color-bg-default)",
            color: isActiveFocus ? "white" : phaseStyles.primaryColor,
            border: `1px solid ${isActiveFocus ? phaseStyles.primaryColor : phaseStyles.primaryColor}`,
          }}
        >
          <img
            src={img("journey-phase.svg")}
            alt="Phase"
            className="w-3.5 h-3.5"
            style={{
              filter: isActiveFocus
                ? "brightness(0) invert(1)"
                : getColorIconFilter(phaseStyles.primaryColor),
              transition: "filter 0.2s ease-in-out",
            }}
          />
          {tJourney("phase?.label", { num: phase.order })}
        </span>
      </div>

      {/* Phase Card */}
      <div
        className="rounded-[8px] overflow-hidden transition-shadow cursor-pointer"
        tabIndex={0}
        onMouseDown={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest("[data-section-subphase-id]")) return;
          event.currentTarget.focus();
        }}
        onFocus={(event) => {
          if (event.target !== event.currentTarget) return;
          setIsCardFocused(true);
        }}
        onBlur={(event) => {
          if (event.target !== event.currentTarget) return;
          setIsCardFocused(false);
        }}
        style={{
          backgroundColor: `color-mix(in srgb, ${phaseStyles.primaryColor} 4%, var(--color-bg-default))`,
          border: `1px solid ${isActiveFocus ? phaseStyles.primaryColor : colorWithOpacity(phaseStyles.primaryColor, 0.25)}`,
          boxShadow: isActiveFocus
            ? `0px 4px 16px 0px ${colorWithOpacity(phaseStyles.primaryColor, 0.22)}`
            : "none",
          transition: "0.2s ease-in-out",
          color: "var(--color-text-default)",
        }}
      >
        {/* Phase Header - Title, Stats, and Expand Button on same line */}
        <div
          className="flex items-center justify-between p-4 pt-3 cursor-pointer transition-colors"
          onClick={onToggleExpand}
        >
          {/* Phase Title & Description */}
          <div className="flex-1 min-w-0 pr-4 pt-2">
            <h3
              className="text-base font-medium mb-1"
              style={{ color: "var(--color-text-default)" }}
            >
              {phase.title}
            </h3>
            {phase.description && (
              <p
                className="text-xs font-normal line-clamp-1"
                style={{ color: "var(--color-text-default)" }}
              >
                {phase.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Stats */}
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 text-xs">
                <img
                  src={img("journey-subphase.svg")}
                  alt={tJourney("hierarchy?.subPhases")}
                  className="w-3.5 h-3.5"
                  style={getPhaseIconStyle(phaseIndex)}
                />
                <span
                  style={{
                    color: "var(--color-text-default)",
                    fontWeight: "500",
                  }}
                >
                  {String(subPhasesCount).padStart(2, "0")}
                </span>
                <span
                  style={{
                    color: "var(--color-text-default)",
                    fontWeight: "400",
                  }}
                >
                  {tJourney(
                    subPhasesCount === 1
                      ? "hierarchy?.subPhase"
                      : "hierarchy?.subPhases",
                  )}
                </span>
              </span>
              <span
                style={{
                  color: colorWithOpacity(phaseStyles.primaryColor, 0.25),
                }}
              >
                |
              </span>
              <span className="flex items-center gap-1 text-xs">
                <img
                  src={img("journey-hierarchy.svg")}
                  alt={tJourney("hierarchy?.activities")}
                  className="w-3.5 h-3.5"
                  style={getPhaseIconStyle(phaseIndex)}
                />
                <span
                  style={{
                    color: "var(--color-text-default)",
                    fontWeight: "500",
                  }}
                >
                  {String(activitiesCount).padStart(2, "0")}
                </span>
                <span
                  style={{
                    color: "var(--color-text-default)",
                    fontWeight: "400",
                  }}
                >
                  {tJourney(
                    activitiesCount === 1
                      ? "hierarchy?.activity"
                      : "hierarchy?.activities",
                  )}
                </span>
              </span>
              <span
                style={{
                  color: colorWithOpacity(phaseStyles.primaryColor, 0.25),
                }}
              >
                |
              </span>
              <span className="flex items-center gap-1 text-xs">
                <img
                  src={img("journey-agents.svg")}
                  alt={tJourney("hierarchy?.agents")}
                  className="w-3.5 h-3.5"
                  style={getPhaseIconStyle(phaseIndex)}
                />
                <span
                  style={{
                    color: "var(--color-text-default)",
                    fontWeight: "500",
                  }}
                >
                  {agentsCount}
                </span>
                <span
                  style={{
                    color: "var(--color-text-default)",
                    fontWeight: "400",
                  }}
                >
                  {tJourney(
                    agentsCount === 1
                      ? "hierarchy?.agent"
                      : "hierarchy?.agents",
                  )}
                </span>
              </span>
            </div>

            {/* Expand/Collapse Button */}
            <button
              type="button"
              className="w-[26px] h-[26px] p-0 rounded-[4px] border hover:bg-[var(--color-bg-muted)] transition-colors flex items-center justify-center"
              style={{ borderColor: phaseStyles.strokeColor }}
              aria-label={isExpanded ? "Collapse phase" : "Expand phase"}
              onClick={(event) => {
                event.stopPropagation();
                onToggleExpand();
              }}
            >
              <img
                src={img("journey-phase-arrow.svg")}
                alt=""
                className={`w-4 h-4 transition-transform ${!isExpanded ? "rotate-180" : ""}`}
                style={getPhaseIconStyle(phaseIndex)}
              />
            </button>
          </div>
        </div>

        {/* SubPhases Grid - Expanded */}
        {isExpanded &&
          (() => {
            const visibleSubPhases = (phase.subPhases ?? []).filter(
              (subPhase) => (subPhase.steps?.length ?? 0) > 0,
            );
            if (visibleSubPhases.length === 0) return null;
            return (
              <>
                <div
                  className="mx-4 h-px"
                  style={{
                    backgroundColor: colorWithOpacity(
                      phaseStyles.primaryColor,
                      0.25,
                    ),
                  }}
                />
                <div className="px-4 pb-4 pt-4">
                  <div className="flex gap-4 flex-wrap pb-2">
                    {visibleSubPhases.map((subPhase) => (
                      <SubPhaseCard
                        key={subPhase.id}
                        subPhase={subPhase}
                        phase={phase}
                        phaseIndex={phaseIndex}
                        isTaskFocused={
                          isTaskFocused && focusedSubPhaseId === subPhase.id
                        }
                        isMarqueeSelected={
                          selectedSubPhaseIds?.has(subPhase.id) === true
                        }
                        focusedStepId={focusedStepId}
                        selectedStepIds={selectedStepIds}
                        onStepClick={onStepClick}
                        onSubStepClick={onSubStepClick}
                        onDeleteStep={onDeleteStep}
                        onAddStep={onAddStep}
                        onRunStep={onRunStep}
                        liveStatusByStepId={liveStatusByStepId}
                        isAddActivityDisabled={isAddActivityDisabled}
                      />
                    ))}
                  </div>
                </div>
              </>
            );
          })()}
      </div>
    </div>
  );
};

// =============================================================================
// View Options Dropdown Component
// =============================================================================

type WorkflowView = "focus" | "end-to-end";
type DependencyView = "section" | "flow";

interface ViewOptionsDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  workflowView: WorkflowView;
  dependencyView: DependencyView;
  onWorkflowViewChange: (view: WorkflowView) => void;
  onDependencyViewChange: (view: DependencyView) => void;
  onSectionClick: () => void;
  onFlowClick: () => void;
}

const ViewOptionsDropdown: React.FC<ViewOptionsDropdownProps> = ({
  isOpen,
  onClose,
  triggerRef,
  workflowView: _workflowView,
  dependencyView,
  onWorkflowViewChange: _onWorkflowViewChange,
  onDependencyViewChange,
  onSectionClick,
  onFlowClick,
}) => {
  const { t: tTooltip } = useTranslation("tooltips");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (isOpen && triggerRef.current && dropdownRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const dropdownHeight = dropdownRef.current.offsetHeight || 400; // Estimated height if not yet rendered
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const spaceAbove = rect.top;

      // Check if there's enough space below
      const shouldPlaceAbove =
        spaceBelow < dropdownHeight + 8 && spaceAbove > spaceBelow;

      setPosition({
        top: shouldPlaceAbove ? rect.top - dropdownHeight - 8 : rect.bottom + 8,
        left: rect.left,
      });
    }
  }, [isOpen, triggerRef]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const MenuItem: React.FC<{
    icon: React.ReactNode;
    label: string;
    isSelected: boolean;
    onClick: () => void;
  }> = ({ icon, label, isSelected, onClick }) => (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-bg-subtle)] transition-colors rounded-lg"
      style={{
        backgroundColor: isSelected ? "var(--color-bg-hover)" : "transparent",
      }}
    >
      <div className="shrink-0 w-6 h-6 flex items-center justify-center">
        {icon}
      </div>
      <span
        className={`flex-1 text-left text-base ${isSelected ? "font-medium" : "font-normal"} text-[var(--color-text-default)]`}
      >
        {label}
      </span>
      {isSelected && (
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          className="shrink-0"
        >
          <path
            d="M16.6668 5L7.50016 14.1667L3.3335 10"
            stroke="#0079D3"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );

  return createPortal(
    <div
      ref={dropdownRef}
      className="fixed bg-[var(--color-bg-default)] rounded-2xl shadow-lg border border-[var(--color-border-default)] z-50"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        padding: "16px",
      }}
    >
      {/* Workflow Section */}
      {/* <div className="mb-4">
        <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-3 px-4">
          WORKFLOW
        </div>
        <div className="space-y-1">
          <MenuItem
            icon={<img src={img('journey-focus.svg')} alt="" className="w-6 h-6" />}
            label="Focus (100%)"
            isSelected={workflowView === 'focus'}
            onClick={() => onWorkflowViewChange('focus')}
          />
          <MenuItem
            icon={<img src={img('journey-end-end.svg')} alt="" className="w-6 h-6" />}
            label="End-to-End"
            isSelected={workflowView === 'end-to-end'}
            onClick={() => onWorkflowViewChange('end-to-end')}
          />
        </div>
      </div> */}

      {/* Dependency View Section */}
      <div>
        <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-3 px-4">
          {tTooltip("journey?.dependencyView")}
        </div>
        <div className="space-y-1">
          <MenuItem
            icon={
              <img
                src={img("journey-section.svg")}
                alt=""
                className="w-4 h-4"
              />
            }
            label={tTooltip("journey?.sectionMode")}
            isSelected={dependencyView === "section"}
            onClick={() => {
              onDependencyViewChange("section");
              onSectionClick();
              onClose();
            }}
          />
          <MenuItem
            icon={
              <img src={img("journey-route.svg")} alt="" className="w-4 h-4" />
            }
            label={tTooltip("journey?.flowMode")}
            isSelected={dependencyView === "flow"}
            onClick={() => {
              onDependencyViewChange("flow");
              onFlowClick();
              onClose();
            }}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
};

interface HeaderMoreOptionsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  onPublishTemplate: () => void;
  isPublishingTemplate: boolean;
  currTemplateStatus: string;
  hasUnsubmittedJourneyChanges?: boolean;
  onRepublishTemplate: () => void;
  isCollabChat: boolean;
  isRunOrRerunEnabled: boolean;
  onViewComments?: () => void;
  onShareSession?: () => void;
  isShareDisabled?: boolean;
}

const HeaderMoreOptionsMenu: React.FC<HeaderMoreOptionsMenuProps> = ({
  isOpen,
  onClose,
  triggerRef,
  onPublishTemplate,
  isPublishingTemplate,
  currTemplateStatus,
  hasUnsubmittedJourneyChanges,
  onRepublishTemplate,
  isCollabChat,
  isRunOrRerunEnabled,
  onViewComments,
  onShareSession,
  isShareDisabled = false,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const triggerRect = triggerRef.current?.getBoundingClientRect();
      if (!triggerRect) return;

      setPosition({
        top: triggerRect.bottom + 6,
        left: triggerRect.right - 190,
      });
    };

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const didClickTrigger =
        triggerRef.current != null && triggerRef.current.contains(target);
      const didClickInsideMenu =
        menuRef.current != null && menuRef.current.contains(target);
      if (!didClickTrigger && !didClickInsideMenu) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    updatePosition();
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="More options"
      className="fixed z-50 min-w-[190px] rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-default)] p-1 shadow-lg"
      style={{
        top: Math.max(8, position.top),
        left: Math.max(8, position.left),
      }}
    >
      {onShareSession ? (
        <AppTooltip
          content={
            isShareDisabled
              ? "Sharing is unavailable while the chat is processing, the journey is executing, or changes are still streaming."
              : ""
          }
          multiline
        >
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-[var(--color-text-default)] transition-colors hover:bg-[var(--color-bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isShareDisabled}
            onClick={() => {
              onShareSession();
              onClose();
            }}
          >
            <LuShare2 />
            <span>Share</span>
          </button>
        </AppTooltip>
      ) : null}
      {["published", "rejected"].includes(currTemplateStatus?.toLowerCase()) ? (
        <>
          <AppTooltip
            content={
              hasUnsubmittedJourneyChanges === false
                ? "Make a journey change before re-publishing for review."
                : !isRunOrRerunEnabled
                  ? "Approve the journey plan to enable Re-publishing."
                  : ""
            }
            multiline={true}
          >
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-[var(--color-text-default)] transition-colors hover:bg-[var(--color-bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={
                isPublishingTemplate ||
                hasUnsubmittedJourneyChanges === false ||
                !isRunOrRerunEnabled
              }
              onClick={() => {
                onRepublishTemplate();
                onClose();
              }}
            >
              <HiOutlineDocumentText />
              <span>Re-publish for Review</span>
            </button>
          </AppTooltip>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-[var(--color-text-default)] transition-colors hover:bg-[var(--color-bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!onViewComments}
            onClick={() => {
              if (onViewComments) {
                onViewComments();
                onClose();
              }
            }}
          >
            <CgLoadbarDoc />
            <span>View Comments</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-[var(--color-text-default)] transition-colors hover:bg-[var(--color-bg-subtle)]"
          disabled={isPublishingTemplate}
          onClick={() => {
            onPublishTemplate();
            onClose();
          }}
        >
          <HiOutlineDocumentText />
          <span>Publish Template</span>
        </button>
      )}
    </div>,
    document.body,
  );
};

type PublishTemplateStep = "description" | "visibility" | "context";
type PublishTemplateMultiSelectField =
  | "ticket_type"
  | "tower"
  | "sub_type"
  | "tech_cluster"
  | "compliance"
  | "environment"
  | "support_tier"
  | "criticality"
  | "geography"
  | "autonomy_gate";

interface PublishTemplateFormState {
  templateName: string;
  templateDescription: string;
  visibility: "private" | "public";
  tags: string[];
  ticket_type: string[];
  tower: string[];
  sub_type: string[];
  tech_cluster: string[];
  compliance: string[];
  environment: string[];
  support_tier: string[];
  criticality: string[];
  geography: string[];
  autonomy_gate: string[];
  adminUserId: string;
}

interface PublishTemplateDialogProps {
  isOpen: boolean;
  step: PublishTemplateStep;
  form: PublishTemplateFormState;
  adminUsers: UserItem[];
  isLoadingAdminUsers: boolean;
  isPublishing: boolean;
  isJourneyApproved: boolean;
  existingTemplateNames: string[];
  sourceType?: string | null;
  readOnly?: boolean;
  readOnlyData?: TemplateContext;
  duplicateTemplateError?: { id: string; name: string } | null;
  emDuplicateCheck?:
    | import("../../api/session-api").TemplateDuplicateCheckResult
    | null;
  isCheckingDuplicate?: boolean;
  onClose: () => void;
  onChange: (next: Partial<PublishTemplateFormState>) => void;
  onPublish: () => void;
  showTemplateError: {
    show: boolean;
    errorType: "none" | "error" | "warning";
    errorMsg: string;
  };
}

interface PublishTemplateSuccessDialogProps {
  isOpen: boolean;
  onClose: () => void;
  isPrivate: boolean;
  templateName: string;
  onGoToMyTemplates: () => void;
}

const PUBLISH_TEMPLATE_STEPS: PublishTemplateStep[] = [
  "description",
  "visibility",
  "context",
];

const PUBLISH_TEMPLATE_STEP_LABELS: Record<PublishTemplateStep, string> = {
  description: "Write a description",
  visibility: "Visibility",
  context: "Business Context",
};

const PublishTemplateDialog: React.FC<PublishTemplateDialogProps> = ({
  isOpen,
  step,
  form,
  adminUsers,
  isLoadingAdminUsers,
  isPublishing,
  isJourneyApproved,
  existingTemplateNames,
  sourceType,
  readOnly,
  readOnlyData,
  duplicateTemplateError,
  emDuplicateCheck,
  isCheckingDuplicate = false,
  onClose,
  onChange,
  onPublish,
  showTemplateError,
}) => {
  const displayForm: PublishTemplateFormState =
    readOnly && readOnlyData
      ? {
          templateName: readOnlyData.templateName ?? "",
          templateDescription: readOnlyData.templateDescription ?? "",
          visibility: (
            readOnlyData.visibility ?? "private"
          ).toLowerCase() as PublishTemplateFormState["visibility"],
          tags: readOnlyData.tags ?? [],
          ticket_type: readOnlyData.ticket_type ?? [],
          tower: readOnlyData.tower ?? [],
          sub_type: readOnlyData.sub_type ?? [],
          tech_cluster: readOnlyData.tech_cluster ?? [],
          compliance: readOnlyData.compliance ?? [],
          environment: readOnlyData.environment ?? [],
          support_tier: readOnlyData.support_tier ?? [],
          criticality: readOnlyData.criticality ?? [],
          geography: readOnlyData.geography ?? [],
          autonomy_gate: readOnlyData.autonomy_gate ?? [],
          adminUserId: "",
        }
      : form;

  const [openDropdown, setOpenDropdown] = useState<
    PublishTemplateMultiSelectField | "adminUser" | null
  >(null);
  const duplicateBlocked = isDuplicateBlocked(emDuplicateCheck);
  const [dropdownDraftValues, setDropdownDraftValues] = useState<
    Record<PublishTemplateMultiSelectField, string[]>
  >({
    ticket_type: [],
    tower: [],
    sub_type: [],
    tech_cluster: [],
    compliance: [],
    environment: [],
    support_tier: [],
    criticality: [],
    geography: [],
    autonomy_gate: [],
  });
  const [draftAdminUserId, setDraftAdminUserId] = useState("");
  const [adminUserSearch, setAdminUserSearch] = useState("");
  const [businessContextOptions, setBusinessContextOptions] = useState<
    Record<PublishTemplateMultiSelectField, string[]>
  >({
    ticket_type: [],
    tower: [],
    sub_type: [],
    tech_cluster: [],
    compliance: [],
    environment: [],
    support_tier: [],
    criticality: [],
    geography: [],
    autonomy_gate: [],
  });
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [visibleStep, setVisibleStep] = useState<PublishTemplateStep>(
    PUBLISH_TEMPLATE_STEPS[0],
  );
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<
    Partial<Record<PublishTemplateStep, HTMLDivElement | null>>
  >({});

  useEffect(() => {
    if (!isOpen) return;

    // Fetch business context options from API
    const fetchBusinessContextOptions = async () => {
      try {
        setIsLoadingOptions(true);
        console.log(
          "[BusinessContext] Fetching options from:",
          `${API_BASE_URL}/v1/template/business-context/all`,
        );

        const response = await authFetch(
          `${API_BASE_URL}/v1/template/business-context/all`,
        );

        console.log("[BusinessContext] Response status:", response.status);

        if (response.ok) {
          const data = await response.json();
          console.log("[BusinessContext] Received data:", data);

          const optionsMap: Record<PublishTemplateMultiSelectField, string[]> =
            {
              ticket_type: [],
              tower: [],
              sub_type: [],
              tech_cluster: [],
              compliance: [],
              environment: [],
              support_tier: [],
              criticality: [],
              geography: [],
              autonomy_gate: [],
            };

          // Map the API response to our options structure
          if (Array.isArray(data)) {
            data.forEach((item: { tag: string; values: string[] }) => {
              console.log(
                "[BusinessContext] Processing item:",
                item.tag,
                "values count:",
                item.values?.length,
              );
              if (item.tag in optionsMap) {
                optionsMap[item.tag as PublishTemplateMultiSelectField] =
                  item.values || [];
              }
            });
          }

          console.log("[BusinessContext] Final options map:", optionsMap);
          setBusinessContextOptions(optionsMap);
        } else {
          const error = await response.text();
          console.error(
            "[BusinessContext] API error response:",
            response.status,
            error,
          );
        }
      } catch (error) {
        console.error(
          "[BusinessContext] Failed to fetch business context options:",
          error,
        );
      } finally {
        setIsLoadingOptions(false);
      }
    };

    // Only fetch if modal is open and we don't already have data
    if (
      isOpen &&
      (!businessContextOptions ||
        Object.values(businessContextOptions).every((arr) => arr.length === 0))
    ) {
      fetchBusinessContextOptions();
    }
  }, [isOpen, businessContextOptions]);

  // Separate effect for escape handler to avoid re-running fetch
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    if (isOpen) {
      window.addEventListener("keydown", onEscape);
      return () => window.removeEventListener("keydown", onEscape);
    }
  }, [isOpen, onClose]);

  // Fetch business context options from API
  useEffect(() => {
    if (!isOpen) return;

    const fetchBusinessContextOptions = async () => {
      try {
        setIsLoadingOptions(true);
        const response = await authFetch(
          `${API_BASE_URL}/v1/template/business-context/all`,
          {
            method: "GET",
          },
        );

        if (!response.ok) {
          await parseAndThrowApiError(response);
        }

        const data = await response.json();
        const optionsMap: Record<PublishTemplateMultiSelectField, string[]> = {
          ticket_type: [],
          tower: [],
          sub_type: [],
          tech_cluster: [],
          compliance: [],
          environment: [],
          support_tier: [],
          criticality: [],
          geography: [],
          autonomy_gate: [],
        };

        // Map the API response to the options map
        data.forEach(
          (item: {
            tag: PublishTemplateMultiSelectField;
            values: string[];
          }) => {
            if (item.tag in optionsMap) {
              optionsMap[item.tag] = item.values;
            }
          },
        );

        setBusinessContextOptions(optionsMap);
      } catch (error) {
        console.error("Error fetching business context options:", error);
      } finally {
        setIsLoadingOptions(false);
      }
    };

    fetchBusinessContextOptions();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setVisibleStep(PUBLISH_TEMPLATE_STEPS[0]);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleScrollStep = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const isAtBottom =
      container.scrollTop + container.clientHeight >=
      container.scrollHeight - 8;
    if (isAtBottom) {
      setVisibleStep(PUBLISH_TEMPLATE_STEPS[PUBLISH_TEMPLATE_STEPS.length - 1]);
      return;
    }
    const containerTop = container.getBoundingClientRect().top;
    const threshold = container.clientHeight * 0.45;
    let activeS: PublishTemplateStep = PUBLISH_TEMPLATE_STEPS[0];
    for (const s of PUBLISH_TEMPLATE_STEPS) {
      const el = sectionRefs.current[s];
      if (!el) continue;
      const elTop = el.getBoundingClientRect().top - containerTop;
      if (elTop <= threshold) {
        activeS = s;
      }
    }
    setVisibleStep(activeS);
  };

  const renderDropdownMultiSelect = (
    field: PublishTemplateMultiSelectField,
    label: string,
    options: string[],
  ) => {
    const values = displayForm[field];
    const draftValues = dropdownDraftValues[field];
    const allValues = options.filter((option) => option !== "All");
    const isAllSelected =
      allValues.length > 0 &&
      allValues.every((option) => draftValues.includes(option));

    const setDraftValues = (nextValues: string[]) => {
      setDropdownDraftValues((prev) => ({
        ...prev,
        [field]: nextValues,
      }));
    };

    const toggleOption = (option: string) => {
      if (option === "All") {
        setDraftValues(isAllSelected ? [] : allValues);
        return;
      }
      const nextValues = draftValues.includes(option)
        ? draftValues.filter((item) => item !== option)
        : [...draftValues, option];
      setDraftValues(nextValues);
    };

    const applySelection = () => {
      onChange({ [field]: draftValues } as Partial<PublishTemplateFormState>);
      setOpenDropdown(null);
    };

    return (
      <div data-dropdown className="relative flex flex-col gap-2">
        <label className="text-xs font-medium text-[var(--color-text-muted)]">
          {label}
        </label>
        <button
          type="button"
          className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[#d9dee8] bg-[#f8fafc] px-3 py-2 text-left"
          onClick={() => {
            if (readOnly) return;
            if (readOnly) return;
            if (openDropdown === field) {
              setOpenDropdown(null);
              return;
            }
            setDropdownDraftValues((prev) => ({
              ...prev,
              [field]: [...values],
            }));
            setOpenDropdown(field);
          }}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {values.length > 0 ? (
              values.map((value) => (
                <span
                  key={value}
                  className="inline-flex items-center rounded-md bg-[#eceff3] px-2 py-1 text-xs text-[#2f3552]"
                >
                  {value}
                  {!readOnly && (
                    <button
                      type="button"
                      className="ml-1 text-[#5b6274]"
                      aria-label={`Remove ${value}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onChange({
                          [field]: values.filter((item) => item !== value),
                        } as Partial<PublishTemplateFormState>);
                      }}
                    >
                      x
                    </button>
                  )}
                </span>
              ))
            ) : (
              <span className="truncate text-sm text-[var(--color-text-muted)]">
                Select
              </span>
            )}
          </span>
          <span className="text-xs text-[var(--color-text-muted)]">▾</span>
        </button>

        {openDropdown === field && (
          <div className="absolute left-0 right-0 top-[72px] z-20 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-default)] shadow-lg">
            <div className="max-h-52 overflow-auto py-1">
              {options.map((option) => {
                const selected =
                  option === "All"
                    ? isAllSelected
                    : draftValues.includes(option);
                return (
                  <label
                    key={option}
                    className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={readOnly}
                      onChange={() => toggleOption(option)}
                      className="h-4 w-4 accent-[#1D154D]"
                    />
                    <span>{option}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end border-t border-[var(--color-border-default)] p-2">
              <button
                type="button"
                className="rounded-md bg-[#46AFB8] px-4 py-2 text-sm font-medium text-white"
                onClick={applySelection}
                disabled={readOnly}
              >
                Apply
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderAdminUserDropdown = () => {
    const selectedAdminUser = adminUsers.find(
      (user) => user.user_id === form.adminUserId,
    );

    const applyAdminSelection = () => {
      onChange({ adminUserId: draftAdminUserId });
      setOpenDropdown(null);
      setAdminUserSearch("");
    };

    const sortedFilteredAdminUsers = [...adminUsers]
      .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email))
      .filter((user) => {
        const q = adminUserSearch.toLowerCase();
        return (
          (user.name || "").toLowerCase().includes(q) ||
          (user.email || "").toLowerCase().includes(q)
        );
      });

    return (
      <div data-dropdown className="relative flex flex-col gap-2">
        <label className="text-xs font-medium text-[var(--color-text-muted)]">
          Admin User
        </label>
        <button
          type="button"
          className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[#d9dee8] bg-[#f8fafc] px-3 py-2 text-left"
          onClick={() => {
            if (openDropdown === "adminUser") {
              setOpenDropdown(null);
              setAdminUserSearch("");
              return;
            }
            setDraftAdminUserId(form.adminUserId);
            setAdminUserSearch("");
            setOpenDropdown("adminUser");
          }}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {selectedAdminUser ? (
              <span className="inline-flex items-center rounded-md bg-[#eceff3] px-2 py-1 text-xs text-[#2f3552]">
                {selectedAdminUser.name}
                <button
                  type="button"
                  className="ml-1 text-[#5b6274]"
                  aria-label="Remove admin user"
                  onClick={(event) => {
                    event.stopPropagation();
                    onChange({ adminUserId: "" });
                  }}
                >
                  x
                </button>
              </span>
            ) : (
              <span className="truncate text-sm text-[var(--color-text-muted)]">
                Select admin user
              </span>
            )}
          </span>
          <span className="text-xs text-[var(--color-text-muted)]">▾</span>
        </button>

        {openDropdown === "adminUser" && (
          <div className="absolute left-0 right-0 top-[72px] z-20 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-default)] shadow-lg">
            <div className="border-b border-[var(--color-border-default)] px-2 py-2">
              <input
                type="text"
                placeholder="Search users..."
                value={adminUserSearch}
                onChange={(e) => setAdminUserSearch(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                className="w-full rounded-lg border border-[#d9dee8] bg-[#f8fafc] px-3 py-1.5 text-sm outline-none focus:border-[#46AFB8]"
                autoFocus
              />
            </div>
            <div className="max-h-48 overflow-auto py-1">
              {isLoadingAdminUsers ? (
                <div className="px-3 py-3 text-sm text-[var(--color-text-muted)]">
                  Loading users...
                </div>
              ) : sortedFilteredAdminUsers.length === 0 ? (
                <div className="px-3 py-3 text-sm text-[var(--color-text-muted)]">
                  No users found
                </div>
              ) : (
                sortedFilteredAdminUsers.map((user) => {
                  const checked = draftAdminUserId === user.user_id;
                  return (
                    <label
                      key={user.user_id}
                      className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm"
                    >
                      <input
                        type="radio"
                        name="publish-template-admin-user"
                        checked={checked}
                        onChange={() => setDraftAdminUserId(user.user_id)}
                        className="h-4 w-4 accent-[#1D154D]"
                      />
                      <span className="truncate">
                        {user.name || user.email}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <div className="flex justify-end border-t border-[var(--color-border-default)] p-2">
              <button
                type="button"
                className="rounded-md bg-[#46AFB8] px-4 py-2 text-sm font-medium text-white"
                onClick={applyAdminSelection}
                disabled={isLoadingAdminUsers}
              >
                Apply
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-4">
      <div className="flex flex-col h-[560px] w-full max-w-[960px] overflow-hidden rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-default)] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-default)] px-6 py-4">
          <h2 className="text-base font-semibold text-[var(--color-text-default)]">
            Publish your template
          </h2>
          <button
            type="button"
            className="text-lg text-[var(--color-text-muted)]"
            onClick={onClose}
            aria-label="Close publish template dialog"
          >
            x
          </button>
        </header>

        <div className="flex flex-1 overflow-hidden">
          <aside className="side-bar w-[220px] shrink-0 border-r border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5">
            <div className="space-y-4">
              {PUBLISH_TEMPLATE_STEPS.map((candidateStep) => {
                const active = candidateStep === visibleStep;
                return (
                  <div
                    key={candidateStep}
                    className="flex items-center gap-2 text-sm"
                  >
                    <span
                      className={`inline-flex h-3 w-3 items-center justify-center rounded-full border ${
                        active
                          ? "border-[#46AFB8] bg-[#46AFB8]"
                          : "border-[var(--color-border-default)] bg-transparent"
                      }`}
                    />
                    <span
                      className={
                        active
                          ? "font-semibold text-[var(--color-text-default)]"
                          : "text-[var(--color-text-muted)]"
                      }
                    >
                      {PUBLISH_TEMPLATE_STEP_LABELS[candidateStep]}
                    </span>
                  </div>
                );
              })}
            </div>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col">
            {/* Error and warning banner */}
            {!isCheckingDuplicate && showTemplateError.show && (
              <div
                className={`mx-6 mt-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${showTemplateError.errorType === "warning" ? "bg-[#B2812114] text-[#826429]" : "bg-[#FF000408] text-[#D60D0D]"}`}
              >
                <RiErrorWarningLine
                  color={
                    showTemplateError.errorType === "warning"
                      ? "#826429"
                      : "#D60D0D"
                  }
                />
                <span
                  className={`text-sm ${showTemplateError.errorType === "warning" ? "text-[#826429]" : "text-[#D60D0D]"}`}
                >
                  {showTemplateError.errorMsg}
                </span>
              </div>
            )}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-auto px-6 py-5"
              onScroll={handleScrollStep}
              onClick={(e) => {
                if (openDropdown !== null) {
                  const target = e.target as HTMLElement;
                  if (!target.closest("[data-dropdown]")) {
                    setOpenDropdown(null);
                  }
                }
              }}
            >
              <div
                ref={(el) => {
                  sectionRefs.current["description"] = el;
                }}
                className="space-y-4"
              >
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--color-text-muted)]">
                    Name *
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    className={`h-11 rounded-lg border px-3 text-sm ${
                      !readOnly &&
                      existingTemplateNames.some(
                        (n) =>
                          n.toLowerCase() ===
                          displayForm.templateName.trim().toLowerCase(),
                      )
                        ? "border-red-400"
                        : "border-[var(--color-border-default)]"
                    }`}
                    value={displayForm.templateName}
                    onChange={(event) =>
                      onChange({ templateName: event.target.value })
                    }
                  />
                  {!readOnly &&
                    existingTemplateNames.some(
                      (n) =>
                        n.toLowerCase() ===
                        displayForm.templateName.trim().toLowerCase(),
                    ) && (
                      <div className="flex items-center gap-1.5 text-xs text-red-500">
                        <span>⊘</span>
                        <span>
                          Template already exists. Rename and save as a new
                          template.
                        </span>
                      </div>
                    )}
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--color-text-muted)]">
                    Description *
                  </label>
                  <textarea
                    readOnly={readOnly}
                    className="min-h-[110px] rounded-lg border border-[var(--color-border-default)] px-3 py-2 text-sm"
                    value={displayForm.templateDescription}
                    onChange={(event) =>
                      onChange({ templateDescription: event.target.value })
                    }
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--color-text-muted)]">
                    Source Type
                  </label>
                  <input
                    type="text"
                    readOnly
                    className="h-11 rounded-lg border border-[var(--color-border-default)] bg-[#f8fafc] px-3 text-sm cursor-default"
                    value={sourceType ?? ""}
                  />
                </div>
                {displayForm.tags.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-medium text-[var(--color-text-muted)]">
                      Tags
                    </label>
                    <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border border-[var(--color-border-default)] bg-[#f8fafc] px-3 py-2">
                      {displayForm.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex rounded-md bg-[#eceff3] px-2 py-1 text-xs text-[#2f3552]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {!duplicateTemplateError && (
                <div
                  ref={(el) => {
                    sectionRefs.current["visibility"] = el;
                  }}
                  className="space-y-4 mt-20"
                >
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-medium text-[var(--color-text-muted)]">
                      Publish to
                    </label>
                    <div className="space-y-3">
                      <button
                        type="button"
                        disabled={readOnly}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                          displayForm.visibility === "private"
                            ? "border-[#bfc8d4] bg-[#ffffff]"
                            : "border-[var(--color-border-default)]"
                        }`}
                        onClick={() => {
                          if (readOnly) return;
                          onChange({ visibility: "private" });
                        }}
                      >
                        <span className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#5ac6cb] text-sm font-semibold text-white">
                            P
                          </span>
                          <span>
                            <span className="block text-sm font-semibold leading-5 text-[#16182c]">
                              Private
                            </span>
                            <span className="block text-xs leading-5 text-[#777b86]">
                              Only you can access
                            </span>
                          </span>
                        </span>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                            displayForm.visibility === "private"
                              ? "border-[#23243a]"
                              : "border-[#d3d7df]"
                          }`}
                          aria-hidden
                        >
                          {displayForm.visibility === "private" ? (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#23243a]" />
                          ) : null}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                          displayForm.visibility === "public"
                            ? "border-[#bfc8d4] bg-[#ffffff]"
                            : "border-[var(--color-border-default)]"
                        }`}
                        onClick={() => {
                          if (readOnly) return;
                          onChange({ visibility: "public" });
                        }}
                      >
                        <span className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#b9a7ff] text-sm font-semibold text-white">
                            P
                          </span>
                          <span>
                            <span className="block text-sm font-semibold leading-5 text-[#16182c]">
                              Public
                            </span>
                            <span className="block text-xs leading-5 text-[#777b86]">
                              Entire Organisation
                            </span>
                          </span>
                        </span>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                            displayForm.visibility === "public"
                              ? "border-[#23243a]"
                              : "border-[#d3d7df]"
                          }`}
                          aria-hidden
                        >
                          {displayForm.visibility === "public" ? (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#23243a]" />
                          ) : null}
                        </span>
                      </button>
                      {displayForm.visibility === "public" &&
                        !isJourneyApproved &&
                        !readOnly && (
                          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                            <span className="mt-0.5 shrink-0">⊘</span>
                            <span>
                              The journey plan must be <strong>Approved</strong>{" "}
                              before publishing as a public template.
                            </span>
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              )}

              {!duplicateTemplateError && (
                <div
                  ref={(el) => {
                    sectionRefs.current["context"] = el;
                  }}
                  className="space-y-4 mt-20"
                >
                  {renderDropdownMultiSelect(
                    "ticket_type",
                    "Ticket Type",
                    businessContextOptions.ticket_type,
                  )}
                  {renderDropdownMultiSelect(
                    "tower",
                    "Tower",
                    businessContextOptions.tower,
                  )}
                  {renderDropdownMultiSelect(
                    "sub_type",
                    "Sub Type",
                    businessContextOptions.sub_type,
                  )}
                  {renderDropdownMultiSelect(
                    "tech_cluster",
                    "Tech Cluster",
                    businessContextOptions.tech_cluster,
                  )}
                  {renderDropdownMultiSelect(
                    "compliance",
                    "Compliance",
                    businessContextOptions.compliance,
                  )}
                  {renderDropdownMultiSelect(
                    "environment",
                    "Environment",
                    businessContextOptions.environment,
                  )}
                  {renderDropdownMultiSelect(
                    "support_tier",
                    "Support Tier",
                    businessContextOptions.support_tier,
                  )}
                  {renderDropdownMultiSelect(
                    "criticality",
                    "Criticality",
                    businessContextOptions.criticality,
                  )}
                  {renderDropdownMultiSelect(
                    "geography",
                    "Geography",
                    businessContextOptions.geography,
                  )}
                  {renderDropdownMultiSelect(
                    "autonomy_gate",
                    "Autonomy Gate",
                    businessContextOptions.autonomy_gate,
                  )}
                  {displayForm.visibility === "public" &&
                    !readOnly &&
                    renderAdminUserDropdown()}
                </div>
              )}
            </div>
          </section>
        </div>

        <footer className="flex shrink-0 flex-col border-t border-[var(--color-border-default)] px-6 py-4 gap-2">
          <div className="flex items-center justify-end gap-4">
            {isCheckingDuplicate && (
              <p className="flex-1 flex flex-row gap-1 items-center text-[13px] text-[var(--color-text-muted)]">
                <RiErrorWarningLine color="#74777A" /> Checking for similar
                templates. This may take a few seconds.
              </p>
            )}
            {!readOnly && (
              <button
                type="button"
                className="rounded-md bg-[#46AFB8] px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
                onClick={onPublish}
                disabled={
                  isPublishing || isCheckingDuplicate || duplicateBlocked
                }
              >
                {isCheckingDuplicate
                  ? "Checking..."
                  : !isCheckingDuplicate &&
                      emDuplicateCheck?.duplicate_found &&
                      !duplicateBlocked
                    ? "Publish Anyway"
                    : isPublishing
                      ? "Publishing..."
                      : "Publish"}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
};

const PublishTemplateSuccessDialog: React.FC<
  PublishTemplateSuccessDialogProps
> = ({ isOpen, onClose, isPrivate, templateName, onGoToMyTemplates }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/30 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isPrivate ? "Template published" : "Template submitting"}
    >
      <div
        className="relative w-full max-w-[540px] rounded-2xl bg-white px-10 py-12 text-center shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="absolute right-5 top-5 text-xl text-[var(--color-text-muted)]"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>

        {isPrivate ? (
          <>
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full"
                style={{
                  background: "linear-gradient(135deg, #46AFB8 0%, #DFA93C 100%)",
                }}
              >
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
            </div>

            <h3 className="text-2xl font-semibold text-[var(--color-text-default)]">
              Template Published! 🎉
            </h3>
            <p className="mx-auto mt-4 max-w-[420px] text-sm leading-6 text-[var(--color-text-muted)]">
              Your{" "}
              <strong className="text-[var(--color-text-default)]">
                {templateName}
              </strong>{" "}
              template has been published and saved to My Templates. The template
              is currently private and available only to you.
            </p>

            <button
              type="button"
              className="mt-8 rounded-lg bg-gradient-to-r from-[#46AFB8] to-[#DFA93C] px-8 py-3 text-sm font-medium text-white"
              onClick={onGoToMyTemplates}
            >
              Go to My Templates
            </button>
          </>
        ) : (
          <>
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center">
              <div className="relative h-20 w-20">
                {/* spinning arc */}
                <svg
                  className="absolute inset-0 animate-spin"
                  style={{ animationDuration: "1.4s" }}
                  width="80"
                  height="80"
                  viewBox="0 0 80 80"
                  fill="none"
                >
                  <circle cx="40" cy="40" r="36" stroke="#e0f4f5" strokeWidth="4" />
                  <circle
                    cx="40"
                    cy="40"
                    r="36"
                    stroke="#46AFB8"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="160"
                    strokeDashoffset="60"
                  />
                </svg>
                {/* static hourglass in centre */}
                <div className="absolute inset-0 flex items-center justify-center text-[#46AFB8]">
                  <svg
                    width="32"
                    height="32"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 22h14" />
                    <path d="M5 2h14" />
                    <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
                    <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
                  </svg>
                </div>
              </div>
            </div>

            <h3 className="text-2xl font-semibold text-[var(--color-text-default)]">
              Submitting Template
            </h3>
            <p className="mx-auto mt-4 max-w-[420px] text-sm leading-6 text-[var(--color-text-muted)]">
              Your template is being processed in the background. You can continue
              working while we complete the submission. It will appear in{" "}
              <strong className="text-[var(--color-text-default)]">
                My Templates
              </strong>{" "}
              once it&apos;s ready.
            </p>

            <button
              type="button"
              className="mt-8 rounded-lg bg-gradient-to-r from-[#46AFB8] to-[#DFA93C] px-8 py-3 text-sm font-medium text-white"
              onClick={onClose}
            >
              Continue Working
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};

// =============================================================================
// Main Component
// =============================================================================

interface SectionPhaseNodeData {
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isExpanded: boolean;
  expandedPhases: Set<string>;
  focusedPhaseId?: string;
  focusedSubPhaseId?: string;
  focusedStepId?: string;
  selectedSubPhaseIds: Set<string>;
  selectedStepIds: Set<string>;
  isViewTask: boolean;
  isPanModeActive: boolean;
  phaseCardRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  togglePhaseExpand: (phaseId: string) => void;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onDeleteStep?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void | Promise<void>;
  onAddStep?: (
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
    anchorStep: StrategyFlowStep,
    title: string,
    description: string,
  ) => void | Promise<void>;
  onRunStep?: (step: StrategyFlowStep) => void | Promise<void>;
  liveStatusByStepId: Map<string, string>;
  isAddActivityDisabled?: boolean;
}

const SECTION_DEFAULT_VIEWPORT = { x: 0, y: 0, zoom: 1 };
const SECTION_PHASE_NODE_WIDTH = 1200;
const SECTION_PHASE_NODE_X = 24;
const SECTION_PHASE_NODE_GAP = 16;
const SECTION_PHASE_NODE_BASE_HEIGHT = 110;
const SECTION_SUBPHASE_CARD_ESTIMATED_HEIGHT = 180;
const SECTION_SUBPHASE_COLUMNS = 3;
const SECTION_CONTENT_BOTTOM_PADDING = 96;
const SECTION_CONTENT_BOTTOM_BUFFER = SECTION_CONTENT_BOTTOM_PADDING;

// Module-level refs for callbacks passed into React Flow node data.
// React Flow may not re-render custom nodes when only function refs in data change.
const sectionOnRunStepRef: {
  current: (step: StrategyFlowStep) => void | Promise<void>;
} = {
  current: (_step: StrategyFlowStep): void => undefined,
};
const sectionTogglePhaseExpandRef: { current: (phaseId: string) => void } = {
  current: (_phaseId: string): void => undefined,
};

function rectanglesIntersect(
  firstRect: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  secondRect: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
): boolean {
  return !(
    firstRect.right < secondRect.left ||
    firstRect.left > secondRect.right ||
    firstRect.bottom < secondRect.top ||
    firstRect.top > secondRect.bottom
  );
}

function areStringSetsEqual(left: Set<string>, right: Set<string>): boolean {
  if (left.size !== right.size) {
    return false;
  }

  for (const value of left) {
    if (!right.has(value)) {
      return false;
    }
  }

  return true;
}

function estimateSectionPhaseNodeHeight(
  phase: StrategyFlowPhase,
  isExpanded: boolean,
): number {
  if (!isExpanded) {
    return SECTION_PHASE_NODE_BASE_HEIGHT;
  }

  const subPhaseCount = phase.subPhases?.length ?? 0;
  if (subPhaseCount === 0) {
    return SECTION_PHASE_NODE_BASE_HEIGHT + 220;
  }

  const rows = Math.max(1, Math.ceil(subPhaseCount / SECTION_SUBPHASE_COLUMNS));
  return (
    SECTION_PHASE_NODE_BASE_HEIGHT +
    rows * SECTION_SUBPHASE_CARD_ESTIMATED_HEIGHT
  );
}

function buildSectionPhaseNodes({
  document,
  expandedPhases,
  measuredPhaseHeights,
  focusedPhaseId,
  focusedSubPhaseId,
  focusedStepId,
  selectedSubPhaseIds,
  selectedStepIds,
  isViewTask,
  isPanModeActive,
  phaseCardRefs,
  onToggleExpand,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  onAddStep,
  onRunStep,
  liveStatusByStepId,
  isAddActivityDisabled = false,
}: {
  document: StrategyFlowDocumentV3;
  expandedPhases: Set<string>;
  measuredPhaseHeights: Record<string, number>;
  focusedPhaseId?: string;
  focusedSubPhaseId?: string;
  focusedStepId?: string;
  selectedSubPhaseIds: Set<string>;
  selectedStepIds: Set<string>;
  isViewTask: boolean;
  isPanModeActive: boolean;
  phaseCardRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onToggleExpand: (phaseId: string) => void;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onDeleteStep?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void | Promise<void>;
  onAddStep?: (
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
    anchorStep: StrategyFlowStep,
    title: string,
    description: string,
  ) => void | Promise<void>;
  onRunStep?: (step: StrategyFlowStep) => void | Promise<void>;
  liveStatusByStepId: Map<string, string>;
  isAddActivityDisabled?: boolean;
}): ReactFlowNode[] {
  let nextY = 24;

  return document.phases.map((phase, phaseIndex) => {
    const isExpanded = expandedPhases.has(phase.id);
    const measuredHeight = measuredPhaseHeights[phase.id];
    const phaseNodeHeight =
      typeof measuredHeight === "number" && measuredHeight > 0
        ? measuredHeight
        : estimateSectionPhaseNodeHeight(phase, isExpanded);
    const node: ReactFlowNode = {
      id: `section-phase-${phase.id}`,
      type: "sectionPhase",
      position: { x: SECTION_PHASE_NODE_X, y: nextY },
      width: SECTION_PHASE_NODE_WIDTH,
      height: phaseNodeHeight,
      draggable: !isPanModeActive,
      dragHandle: ".journey-section-reactflow-phase__drag-handle",
      selectable: false,
      deletable: false,
      data: {
        phase,
        phaseIndex,
        isExpanded,
        expandedPhases,
        focusedPhaseId,
        focusedSubPhaseId,
        focusedStepId,
        selectedSubPhaseIds,
        selectedStepIds,
        isViewTask,
        isPanModeActive,
        phaseCardRefs,
        togglePhaseExpand: onToggleExpand,
        onStepClick,
        onSubStepClick,
        onDeleteStep,
        onAddStep,
        onRunStep,
        liveStatusByStepId,
        isAddActivityDisabled,
      },
      style: {
        height: phaseNodeHeight,
      },
    };

    nextY += phaseNodeHeight + SECTION_PHASE_NODE_GAP;
    return node;
  });
}

const SectionPhaseNode: React.FC<ReactFlowNodeProps> = ({ data }) => {
  const sectionData = data as unknown as SectionPhaseNodeData;

  return (
    <div className="journey-section-reactflow-phase nodrag w-full">
      <PhaseCard
        phase={sectionData.phase}
        phaseIndex={sectionData.phaseIndex}
        isExpanded={sectionData.isExpanded}
        isTaskFocused={
          sectionData.isViewTask &&
          sectionData.focusedPhaseId === sectionData.phase.id
        }
        focusedSubPhaseId={sectionData.focusedSubPhaseId}
        focusedStepId={sectionData.focusedStepId}
        selectedSubPhaseIds={sectionData.selectedSubPhaseIds}
        selectedStepIds={sectionData.selectedStepIds}
        containerRef={(node) => {
          sectionData.phaseCardRefs.current[sectionData.phase.id] = node;
        }}
        onToggleExpand={() =>
          sectionTogglePhaseExpandRef.current(sectionData.phase.id)
        }
        onStepClick={sectionData.onStepClick}
        onSubStepClick={sectionData.onSubStepClick}
        onDeleteStep={sectionData.onDeleteStep}
        onAddStep={sectionData.onAddStep}
        onRunStep={(step) => sectionOnRunStepRef.current(step)}
        liveStatusByStepId={sectionData.liveStatusByStepId}
        isAddActivityDisabled={sectionData.isAddActivityDisabled}
      />
    </div>
  );
};

const sectionNodeTypes: ReactFlowNodeTypes = {
  sectionPhase: SectionPhaseNode,
};

/** Re-measure section nodes after layout changes so React Flow clears visibility:hidden. */
const SectionNodeInternalsSync: React.FC<{
  nodeIds: string[];
  layoutKey: string;
}> = ({ nodeIds, layoutKey }) => {
  const updateNodeInternals = useUpdateNodeInternals();
  const nodeIdsKey = nodeIds.join("|");

  useEffect(() => {
    if (!nodeIdsKey) {
      return;
    }
    const ids = nodeIdsKey.split("|");
    const frameId = window.requestAnimationFrame(() => {
      ids.forEach((nodeId) => {
        updateNodeInternals(nodeId);
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [layoutKey, nodeIdsKey, updateNodeInternals]);

  return null;
};

interface JourneySectionReactFlowViewProps {
  document: StrategyFlowDocumentV3;
  expandedPhases: Set<string>;
  focusedPhaseId?: string;
  focusedSubPhaseId?: string;
  focusedStepId?: string;
  isViewTask: boolean;
  isPanModeActive: boolean;
  zoomLevel: number;
  fitViewRequest: number;
  phaseCardRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onToggleExpand: (phaseId: string) => void;
  onStepClick?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void;
  onSubStepClick?: (
    subStep: StrategyFlowSubStep,
    step: StrategyFlowStep,
  ) => void;
  onDeleteStep?: (
    step: StrategyFlowStep,
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
  ) => void | Promise<void>;
  onAddStep?: (
    subPhase: StrategyFlowSubPhase,
    phase: StrategyFlowPhase,
    anchorStep: StrategyFlowStep,
    title: string,
    description: string,
  ) => void | Promise<void>;
  onRunStep?: (step: StrategyFlowStep) => void | Promise<void>;
  liveStatusByStepId: Map<string, string>;
  isAddActivityDisabled?: boolean;
  onSelectedStepCountChange?: (count: number) => void;
  onSelectedStepIdsChange?: (stepIds: string[]) => void;
}

const JourneySectionReactFlowView: React.FC<
  JourneySectionReactFlowViewProps
> = ({
  document,
  expandedPhases,
  focusedPhaseId,
  focusedSubPhaseId,
  focusedStepId,
  isViewTask,
  isPanModeActive,
  zoomLevel,
  fitViewRequest,
  phaseCardRefs,
  onToggleExpand,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  onAddStep,
  onRunStep,
  liveStatusByStepId,
  isAddActivityDisabled = false,
  onSelectedStepCountChange,
  onSelectedStepIdsChange,
}) => {
  // Keep module-level ref in sync so SectionPhaseNode always calls the latest callback
  // (React Flow doesn't re-render custom nodes when data changes by reference only).
  sectionOnRunStepRef.current =
    onRunStep ?? ((_step: StrategyFlowStep): void => undefined);

  const sectionContainerRef = useRef<HTMLDivElement>(null);
  const [selectedSubPhaseIds, setSelectedSubPhaseIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedStepIds, setSelectedStepIds] = useState<Set<string>>(
    new Set(),
  );
  const [marqueeRect, setMarqueeRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const isMarqueeSelectingRef = useRef(false);
  const [measuredPhaseHeights, setMeasuredPhaseHeights] = useState<
    Record<string, number>
  >({});

  useEffect(() => {
    onSelectedStepCountChange?.(selectedStepIds.size);
  }, [onSelectedStepCountChange, selectedStepIds]);

  const subPhaseMetaById = useMemo(() => {
    const map = new Map<
      string,
      { title: string; parentPhaseId: string; stepCount: number }
    >();
    (document.phases ?? []).forEach((phase) => {
      (phase.subPhases ?? []).forEach((subPhase) => {
        map.set(subPhase.id, {
          title: resolveSubPhaseDisplayTitle(subPhase),
          parentPhaseId: phase.id,
          stepCount: subPhase.steps?.length ?? 0,
        });
      });
    });
    return map;
  }, [document.phases]);

  const stepMetaById = useMemo(() => {
    const map = new Map<
      string,
      { title: string; subPhaseId: string; parentPhaseId: string }
    >();
    (document.phases ?? []).forEach((phase) => {
      (phase.subPhases ?? []).forEach((subPhase) => {
        (subPhase.steps ?? []).forEach((step) => {
          map.set(step.id, {
            title: step.title,
            subPhaseId: subPhase.id,
            parentPhaseId: phase.id,
          });
        });
      });
    });
    return map;
  }, [document.phases]);

  useEffect(() => {
    const validSubPhaseIds = new Set<string>();
    const validStepIds = new Set<string>();

    (document.phases ?? []).forEach((phase) => {
      (phase.subPhases ?? []).forEach((subPhase) => {
        validSubPhaseIds.add(subPhase.id);
        (subPhase.steps ?? []).forEach((step) => {
          validStepIds.add(step.id);
        });
      });
    });

    setSelectedSubPhaseIds((previous) => {
      let changed = false;
      const next = new Set<string>();
      previous.forEach((subPhaseId) => {
        if (validSubPhaseIds.has(subPhaseId)) {
          next.add(subPhaseId);
          return;
        }
        changed = true;
      });
      return changed ? next : previous;
    });

    setSelectedStepIds((previous) => {
      let changed = false;
      const next = new Set<string>();
      previous.forEach((stepId) => {
        if (validStepIds.has(stepId)) {
          next.add(stepId);
          return;
        }
        changed = true;
      });
      return changed ? next : previous;
    });
  }, [document.phases]);

  useEffect(() => {
    onSelectedStepIdsChange?.(Array.from(selectedStepIds));
  }, [onSelectedStepIdsChange, selectedStepIds]);

  useEffect(() => {
    const observers: ResizeObserver[] = [];

    const syncMeasuredHeights = () => {
      setMeasuredPhaseHeights((previousHeights) => {
        const nextHeights: Record<string, number> = {};

        (document.phases ?? []).forEach((phase) => {
          const cardNode = phaseCardRefs.current[phase.id];
          if (!cardNode) return;
          // Measure the closest ReactFlow node wrapper to capture full height including any expanded inputs
          const rfNode = cardNode.closest(
            ".react-flow__node-sectionPhase",
          ) as HTMLElement | null;
          const measureTarget = rfNode ?? cardNode;
          nextHeights[phase.id] = Math.ceil(
            measureTarget.getBoundingClientRect().height,
          );
        });

        const previousKeys = Object.keys(previousHeights);
        const nextKeys = Object.keys(nextHeights);
        if (nextKeys.length === 0 && previousKeys.length > 0) {
          return previousHeights;
        }
        if (previousKeys.length !== nextKeys.length) {
          return nextHeights;
        }

        for (const key of nextKeys) {
          const previousValue = previousHeights[key] ?? 0;
          if (Math.abs(previousValue - nextHeights[key]) > 1) {
            return nextHeights;
          }
        }

        return previousHeights;
      });
    };

    (document.phases ?? []).forEach((phase) => {
      const cardNode = phaseCardRefs.current[phase.id];
      if (!cardNode) return;

      const resizeObserver = new ResizeObserver(() => {
        syncMeasuredHeights();
      });
      resizeObserver.observe(cardNode);
      // Also observe the ReactFlow node wrapper to catch full height changes (e.g. Add Activity input)
      const rfNodeWrapper = cardNode.closest(
        ".react-flow__node-sectionPhase",
      ) as HTMLElement | null;
      if (rfNodeWrapper && rfNodeWrapper !== cardNode) {
        resizeObserver.observe(rfNodeWrapper);
      }
      observers.push(resizeObserver);
    });

    const rafId = window.requestAnimationFrame(syncMeasuredHeights);
    let retryCount = 0;
    let retryRafId = 0;
    const retryUntilRefsReady = () => {
      const hasMeasuredRef = (document.phases ?? []).some(
        (phase) => phaseCardRefs.current[phase.id] != null,
      );
      if (!hasMeasuredRef && retryCount < 45) {
        retryCount += 1;
        syncMeasuredHeights();
        retryRafId = window.requestAnimationFrame(retryUntilRefsReady);
      }
    };
    retryRafId = window.requestAnimationFrame(retryUntilRefsReady);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.cancelAnimationFrame(retryRafId);
      observers.forEach((observer) => observer.disconnect());
    };
  }, [document.phases, expandedPhases, phaseCardRefs]);

  const baseSectionNodes = useMemo(
    () =>
      buildSectionPhaseNodes({
        document,
        expandedPhases,
        measuredPhaseHeights,
        focusedPhaseId,
        focusedSubPhaseId,
        focusedStepId,
        selectedSubPhaseIds,
        selectedStepIds,
        isViewTask,
        isPanModeActive,
        phaseCardRefs,
        onToggleExpand,
        onStepClick,
        onSubStepClick,
        onDeleteStep,
        onAddStep,
        onRunStep,
        liveStatusByStepId,
        isAddActivityDisabled,
      }),
    [
      document,
      expandedPhases,
      measuredPhaseHeights,
      focusedPhaseId,
      focusedSubPhaseId,
      focusedStepId,
      selectedSubPhaseIds,
      selectedStepIds,
      isViewTask,
      isPanModeActive,
      phaseCardRefs,
      onToggleExpand,
      onStepClick,
      onSubStepClick,
      onDeleteStep,
      onAddStep,
      onRunStep,
      liveStatusByStepId,
      isAddActivityDisabled,
    ],
  );

  const [sectionNodePositions, setSectionNodePositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const activelyDraggedNodeIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const validIds = new Set(baseSectionNodes.map((node) => node.id));
    setSectionNodePositions((previous) => {
      let changed = false;
      const next: Record<string, { x: number; y: number }> = {};

      Object.entries(previous).forEach(([nodeId, position]) => {
        if (!validIds.has(nodeId)) {
          changed = true;
          return;
        }
        // If a node position was overridden by drag but the base position has since changed
        // (e.g. due to a preceding node growing), clear the drag override so the node
        // follows the recalculated layout position.
        const baseNode = baseSectionNodes.find((n) => n.id === nodeId);
        if (
          baseNode &&
          !activelyDraggedNodeIdsRef.current.has(nodeId) &&
          (Math.abs(position.y - baseNode.position.y) > 1 ||
            Math.abs(position.x - baseNode.position.x) > 1)
        ) {
          changed = true;
          return;
        }
        next[nodeId] = position;
      });

      return changed ? next : previous;
    });
  }, [baseSectionNodes]);

  const layoutNodes = useMemo(
    () =>
      baseSectionNodes.map((node) => ({
        ...node,
        position: sectionNodePositions[node.id] ?? node.position,
      })),
    [baseSectionNodes, sectionNodePositions],
  );

  const sectionNodes = layoutNodes;

  const sectionNodesLayoutKey = useMemo(
    () =>
      sectionNodes
        .map(
          (node) =>
            `${node.id}:${node.height ?? node.style?.height ?? 0}:${node.position.y}`,
        )
        .join("|"),
    [sectionNodes],
  );

  const sectionContentHeight = useMemo(() => {
    if (sectionNodes.length === 0) {
      return 400;
    }

    const maxNodeBottom = sectionNodes.reduce((maxBottom, node) => {
      const fallbackHeight =
        node.type === "sectionPhase"
          ? SECTION_PHASE_NODE_BASE_HEIGHT
          : SECTION_SUBPHASE_CARD_ESTIMATED_HEIGHT;
      const resolvedHeight =
        typeof node.height === "number" && node.height > 0
          ? node.height
          : typeof node.style?.height === "number" && node.style.height > 0
            ? node.style.height
            : fallbackHeight;

      return Math.max(maxBottom, node.position.y + resolvedHeight);
    }, 0);

    return Math.max(400, Math.ceil(maxNodeBottom + SECTION_CONTENT_BOTTOM_BUFFER));
  }, [sectionNodes]);

  const scaledSectionContentMinHeight = useMemo(() => {
    const scaledContentHeight = Math.ceil((sectionContentHeight * zoomLevel) / 100);
    // Keep enough scroll extent for zoomed content without adding extra static space.
    return Math.max(sectionContentHeight, scaledContentHeight);
  }, [sectionContentHeight, zoomLevel]);

  const sectionPanHandlers = useDragToPan(
    sectionContainerRef,
    isPanModeActive,
    {
      forwardWheel: true,
    },
  );

  sectionTogglePhaseExpandRef.current = onToggleExpand;

  useEffect(() => {
    if (fitViewRequest <= 0) {
      return;
    }

    sectionContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [fitViewRequest]);

  const onSectionNodesChange = useCallback((changes: ReactFlowNodeChange[]) => {
    if (isMarqueeSelectingRef.current) {
      return;
    }

    setSectionNodePositions((previous) => {
      let changed = false;
      const next = { ...previous };

      changes.forEach((change) => {
        if (change.type !== "position" || !change.position) {
          return;
        }

        const isDragDrivenUpdate =
          change.dragging === true ||
          activelyDraggedNodeIdsRef.current.has(change.id);
        if (!isDragDrivenUpdate) {
          return;
        }

        const prevPosition = next[change.id];
        if (
          prevPosition?.x === change.position.x &&
          prevPosition?.y === change.position.y
        ) {
          return;
        }

        next[change.id] = {
          x: change.position.x,
          y: change.position.y,
        };
        changed = true;
      });

      return changed ? next : previous;
    });
  }, []);

  const onSectionNodeDragStart = useCallback(
    (_event: React.MouseEvent, node: ReactFlowNode) => {
      activelyDraggedNodeIdsRef.current.add(node.id);
    },
    [],
  );

  const onSectionNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: ReactFlowNode) => {
      activelyDraggedNodeIdsRef.current.delete(node.id);

      setSectionNodePositions((previous) => {
        const prevPosition = previous[node.id];
        if (
          prevPosition?.x === node.position.x &&
          prevPosition?.y === node.position.y
        ) {
          return previous;
        }

        return {
          ...previous,
          [node.id]: {
            x: node.position.x,
            y: node.position.y,
          },
        };
      });
    },
    [],
  );

  const handleSectionMouseDownCapture = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (isPanModeActive || event.button !== 0) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target?.closest("button, input, textarea, select, a, [role='button']")
      ) {
        return;
      }

      const clickedStepElement = target?.closest("[data-section-step-id]");
      const clickedSubPhaseElement = target?.closest(
        "[data-section-subphase-id]",
      );
      const clickedGroupableElement = Boolean(
        clickedStepElement || clickedSubPhaseElement,
      );

      if (!clickedGroupableElement) {
        setSelectedSubPhaseIds((previous) =>
          previous.size === 0 ? previous : new Set<string>(),
        );
        setSelectedStepIds((previous) =>
          previous.size === 0 ? previous : new Set<string>(),
        );
      }

      const container = sectionContainerRef.current;
      if (!container) {
        return;
      }

      const startClientX = event.clientX;
      const startClientY = event.clientY;
      let isSelecting = false;
      let latestSelectedSubPhaseIds = new Set<string>();
      let latestSelectedStepIds = new Set<string>();

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const deltaX = Math.abs(moveEvent.clientX - startClientX);
        const deltaY = Math.abs(moveEvent.clientY - startClientY);

        if (!isSelecting && deltaX < 6 && deltaY < 6) {
          return;
        }

        isSelecting = true;
        isMarqueeSelectingRef.current = true;

        const viewportRect = {
          left: Math.min(startClientX, moveEvent.clientX),
          right: Math.max(startClientX, moveEvent.clientX),
          top: Math.min(startClientY, moveEvent.clientY),
          bottom: Math.max(startClientY, moveEvent.clientY),
        };

        const containerRect = container.getBoundingClientRect();
        setMarqueeRect({
          left: viewportRect.left - containerRect.left,
          top: viewportRect.top - containerRect.top,
          width: viewportRect.right - viewportRect.left,
          height: viewportRect.bottom - viewportRect.top,
        });

        latestSelectedSubPhaseIds = new Set<string>();
        latestSelectedStepIds = new Set<string>();

        // Collect intersecting steps first (most specific / innermost element)
        container
          .querySelectorAll<HTMLElement>("[data-section-step-id]")
          .forEach((stepElement) => {
            const stepId = stepElement.dataset.sectionStepId;
            if (!stepId) return;
            if (
              rectanglesIntersect(
                viewportRect,
                stepElement.getBoundingClientRect(),
              )
            ) {
              latestSelectedStepIds.add(stepId);
            }
          });

        // Collect intersecting sub-phases, but exclude any whose steps are already selected
        // (step cards are nested inside sub-phase cards, so bounding rects overlap)
        const subPhaseIdsWithSelectedSteps = new Set<string>();
        latestSelectedStepIds.forEach((stepId) => {
          const parentSubPhaseId = stepMetaById.get(stepId)?.subPhaseId;
          if (parentSubPhaseId)
            subPhaseIdsWithSelectedSteps.add(parentSubPhaseId);
        });

        container
          .querySelectorAll<HTMLElement>("[data-section-subphase-id]")
          .forEach((subPhaseElement) => {
            const subPhaseId = subPhaseElement.dataset.sectionSubphaseId;
            if (!subPhaseId) return;
            // Skip sub-phases that contain an already-selected step
            if (subPhaseIdsWithSelectedSteps.has(subPhaseId)) return;
            if (
              rectanglesIntersect(
                viewportRect,
                subPhaseElement.getBoundingClientRect(),
              )
            ) {
              latestSelectedSubPhaseIds.add(subPhaseId);
            }
          });

        setSelectedSubPhaseIds((previous) =>
          areStringSetsEqual(previous, latestSelectedSubPhaseIds)
            ? previous
            : new Set(latestSelectedSubPhaseIds),
        );
        setSelectedStepIds((previous) =>
          areStringSetsEqual(previous, latestSelectedStepIds)
            ? previous
            : new Set(latestSelectedStepIds),
        );
      };

      const handleMouseUp = () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
        isMarqueeSelectingRef.current = false;
        setMarqueeRect(null);

        if (!isSelecting) {
          return;
        }

        const selectedSubPhases = Array.from(latestSelectedSubPhaseIds)
          .map((id) => {
            const meta = subPhaseMetaById.get(id);
            if (!meta) return null;
            return {
              id,
              title: meta.title,
              parentPhaseId: meta.parentPhaseId,
              stepCount: meta.stepCount,
            };
          })
          .filter(Boolean);

        const selectedSteps = Array.from(latestSelectedStepIds)
          .map((id) => {
            const meta = stepMetaById.get(id);
            if (!meta) return null;
            return {
              id,
              title: meta.title,
              subPhaseId: meta.subPhaseId,
              parentPhaseId: meta.parentPhaseId,
            };
          })
          .filter(Boolean);

        if (selectedSubPhases.length > 0) {
          console.log("Selected sub-phases:", selectedSubPhases);
        }
        if (selectedSteps.length > 0) {
          console.log("Selected steps:", selectedSteps);
        }
      };

      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    },
    [isPanModeActive, stepMetaById, subPhaseMetaById],
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 relative">
      <div
        ref={sectionContainerRef}
        className={`flex-1 min-h-0 overflow-auto relative journey-dotted-surface journey-section-scroll-surface${
          isPanModeActive
            ? sectionPanHandlers.isDragging
              ? " cursor-grabbing"
              : " cursor-grab"
            : ""
        }`}
        onMouseDownCapture={
          isPanModeActive ? undefined : handleSectionMouseDownCapture
        }
        style={{
          scrollbarWidth: "thin",
          userSelect: marqueeRect ? "none" : undefined,
        }}
      >
        {isPanModeActive ? (
          <div
            aria-hidden="true"
            className={`absolute inset-0 z-[20] ${
              sectionPanHandlers.isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            {...sectionPanHandlers.overlayProps}
          />
        ) : null}
        {marqueeRect && (
          <div
            className="absolute z-50 pointer-events-none"
            style={{
              left: marqueeRect.left,
              top: marqueeRect.top,
              width: marqueeRect.width,
              height: marqueeRect.height,
              border: "1px solid #409eff",
              background: "rgba(64, 158, 255, 0.15)",
            }}
          />
        )}
        <div
          className="px-6 pt-6"
          style={{
            minHeight: scaledSectionContentMinHeight,
            paddingBottom: SECTION_CONTENT_BOTTOM_PADDING,
          }}
        >
          <div
            className="origin-top-left transition-transform duration-200"
            style={{
              transform: `scale(${zoomLevel / 100})`,
              transformOrigin: "top left",
              width: `${10000 / zoomLevel}%`,
            }}
          >
            <ReactFlowProvider>
              <ReactFlow
                nodes={sectionNodes}
                edges={[]}
                onNodesChange={onSectionNodesChange}
                onNodeDragStart={onSectionNodeDragStart}
                onNodeDragStop={onSectionNodeDragStop}
                nodeTypes={sectionNodeTypes}
                nodesDraggable={false}
                nodesConnectable={false}
                selectionOnDrag={false}
                selectionMode={SelectionMode.Partial}
                panOnDrag={false}
                panOnScroll={false}
                zoomOnScroll={false}
                zoomOnPinch={false}
                zoomOnDoubleClick={false}
                preventScrolling={false}
                defaultViewport={SECTION_DEFAULT_VIEWPORT}
                minZoom={1}
                maxZoom={1}
                fitView={false}
                proOptions={{ hideAttribution: true }}
                className="journey-flow-react-flow journey-flow-react-flow--section"
                style={{
                  width: "100%",
                  height: sectionContentHeight,
                }}
              >
                <SectionNodeInternalsSync
                  nodeIds={sectionNodes.map((node) => node.id)}
                  layoutKey={sectionNodesLayoutKey}
                />
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={16}
                  size={1}
                  color="rgba(156, 163, 175, 0.4)"
                />
              </ReactFlow>
            </ReactFlowProvider>
          </div>
        </div>
      </div>
    </div>
  );
};

const HierarchicalJourneyFlowView: React.FC<
  HierarchicalJourneyFlowViewProps
> = ({
  document,
  journeyId: journeyIdProp,
  journeyTiming,
  journeyTitle,
  journeyStatus,
  onStepClick,
  onSubStepClick,
  onFileExplorerClick,
  onSaveJourney,
  onDraftUpdated,
  isReadOnly: _isReadOnly = false,
  isCollabChat = false,
  isTemplatePreview = false,
  journeyRunStarted = false,
  deliverablesHost = "journey-tab",
  chatSessionId,
  projectId,
  onShowNotificationToast,
  onOpenPublishedCode,
  templateStatus,
  currTemplateId,
  isTemplateOpened,
  onViewComments,
  onShareSession,
  isShareDisabled: isShareDisabledByStream = false,
}) => {
  const { t: tTooltip } = useTranslation("tooltips");
  const { t: tJourney } = useTranslation("journey");
  const isJourneyReadOnly = _isReadOnly || isTemplatePreview;
  const storeJourneyId = useCanvasSessionStore((s) => s.journeyId);
  const draftId = useCanvasSessionStore((s) => s.draftId);
  const activeSourceJourneyVersionId = useTabMetadataStore((s) =>
    chatSessionId ? (s.tabs[chatSessionId]?.activeVersionId ?? null) : null,
  );
  const rawJourneyId = journeyIdProp ?? storeJourneyId;
  const journeyId: string | undefined =
    typeof rawJourneyId === "string" && rawJourneyId.trim().length > 0
      ? rawJourneyId
      : undefined;
  const getJourneyDraft = useGetJourneyDraft();
  const listUsers = useListUsers();
  const updateJourneyDraft = useUpdateJourneyDraft();
  const draftStreamHandlers = useDraftStreamStore((s) => s.handlers);
  const storeDocument = useStrategyFlowStore((s) => s.document);
  const [currentDocument, setCurrentDocument] = useState(document);
  const phaseCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // Remount the section React Flow instance when agent streams finish.
  // Without this, `JourneySectionReactFlowView` keeps stale internal state
  // after a run completes — measured heights, drag positions, and React
  // Flow's internal node store can collapse when streamed document updates
  // re-render inner cards faster than ResizeObserver can re-measure.
  const [sectionStreamRemountTick, setSectionStreamRemountTick] = useState(0);
  const [selectedGroupedStepIds, setSelectedGroupedStepIds] = useState<
    string[]
  >([]);
  const [hasReceivedSystemStreamResponse, setHasReceivedSystemStreamResponse] =
    useState(false);
  // Live execution lifecycle for this session, driven by the journey_run_*
  // stream events:
  //   "idle"    — no run observed this session → fall back to hydrated status.
  //   "running" — journey_run_started seen → controls disabled.
  //   "done"    — journey_run_completed/failed seen → controls re-enabled.
  // Needed because the Canvas `journeyRunStarted` prop stays true after a run
  // completes, so it can't distinguish "running" from "finished".
  const [liveExecutionState, setLiveExecutionState] = useState<
    "idle" | "running" | "done"
  >("idle");
  // Track if Plan Approved event is received in this session
  const [isPlanApprovedInSession, setIsPlanApprovedInSession] = useState(false);
  const [isExecutingRun, setIsExecutingRun] = useState(false);
  // True when journey is paused (journey_run_paused received). Cleared on journey_run_resumed or new run.
  // Initialized from journeyStatus prop so the "Resume" button shows immediately on hydration
  // without waiting for the async reconnect hook to dispatch synthetic events.
  const [isExecutionPaused, setIsExecutionPaused] = useState(
    typeof journeyStatus === "string" &&
      journeyStatus.trim() === "execution_paused",
  );
  // True after Pause is clicked, until journey_run_paused is confirmed by stream.
  const [isPausePending, setIsPausePending] = useState(false);
  // True after Resume is clicked, until journey_run_resumed is confirmed by stream.
  const [isResumePending, setIsResumePending] = useState(false);
  const setJourneyInterrupted = useStepProgressStore(
    (s) => s.setJourneyInterrupted,
  );
  const pendingHitl = useHitlStore((s) => s.pending);
  const setPendingHitl = useHitlStore((s) => s.setPending);

  // ── Diff tab state ──────────────────────────────────────────────────────────
  type DiffCommitFile = {
    sha?: string;
    filename: string;
    status: string;
    patch?: string | null;
    previous_filename?: string | null;
    raw_url?: string;
  };

  type DiffCommitResponse = {
    sha: string;
    html_url: string;
    files: DiffCommitFile[];
  };

  type DiffSidebarFile = {
    filename: string;
    status: string;
    previous_filename?: string | null;
    baseRawUrl?: string;
    headRawUrl?: string;
  };

  type DiffTreeNode = {
    name: string;
    fullPath: string;
    isFile: boolean;
    file?: DiffSidebarFile;
    children: DiffTreeNode[];
  };

  type BranchCommitShasResponse = {
    branch: string;
    current_commit_sha: string;
    previous_commit_sha: string | null;
  };

  type DiffContentResponse = {
    type: string;
    path: string;
    content?: string | null;
    encoding?: string | null;
  };

  // TODO: move to runtime config/env once keys are finalized.
  const DIFF_REPO_OWNER = "Accenture-NEU";
  const DIFF_REPO_NAME = "312826_Canvas";
  const DIFF_BRANCH_NAME = "feat/RIAI-7654-new-journey-flow";

  // Hardcoded commit responses (JSON-only mode; no API calls)
  const _BASE_COMMIT_RESPONSE: DiffCommitResponse = {
    sha: "45c89b74e28b3f907710b53787c28b2a5507c182",
    html_url:
      "https://github.com/Accenture-NEU/312826_Reinvention.AI/commit/45c89b74e28b3f907710b53787c28b2a5507c182",
    files: [
      {
        sha: "8ba2cce5eb04605c554dc3149d7a0fbb42e41a80",
        filename: "packages/canvas/backend/k8s/deployment.yaml",
        status: "modified",
        raw_url:
          "https://github.com/Accenture-NEU/312826_Reinvention.AI/raw/45c89b74e28b3f907710b53787c28b2a5507c182/packages%2Fcanvas%2Fbackend%2Fk8s%2Fdeployment.yaml",
        patch:
          '@@ -50,7 +50,30 @@ spec:\n                   matchLabels:\n                     app.kubernetes.io/name: canvas-backend\n                 topologyKey: kubernetes.io/hostname\n-\n+      initContainers:\n+        - name: alembic-migration\n+          image: reinvention-ai/canvas-backend:latest\n+          imagePullPolicy: Always\n+          command: ["alembic", "upgrade", "head"]\n+          workingDir: /app\n+          envFrom:\n+            - configMapRef:\n+                name: canvas-backend-config\n+            - secretRef:\n+                name: canvas-backend-secrets\n+          resources:\n+            requests:\n+              cpu: 100m\n+              memory: 256Mi\n+            limits:\n+              cpu: 300m\n+              memory: 512Mi\n+          securityContext:\n+            allowPrivilegeEscalation: false\n+            readOnlyRootFilesystem: true\n+            capabilities:\n+              drop:\n+                - ALL\n       containers:\n         - name: api\n           image: reinvention-ai/canvas-backend:latest',
      },
    ],
  };

  const _HEAD_COMMIT_RESPONSE: DiffCommitResponse = {
    sha: "e0a8d6342603f8592e470b0b41fc802ff6680c04",
    html_url:
      "https://github.com/Accenture-NEU/312826_Reinvention.AI/commit/e0a8d6342603f8592e470b0b41fc802ff6680c04",
    files: [
      {
        sha: "c96f52fe227544124c2b39c6e539ed49a5ae0fa8",
        filename: "packages/canvas/web/src/components/Header.tsx",
        status: "modified",
        raw_url:
          "https://github.com/Accenture-NEU/312826_Reinvention.AI/raw/e0a8d6342603f8592e470b0b41fc802ff6680c04/packages%2Fcanvas%2Fweb%2Fsrc%2Fcomponents%2FHeader.tsx",
        patch:
          "@@ -2,11 +2,10 @@ import React from 'react';\n import { Link } from 'react-router-dom';\n \n import { useTheme } from '../contexts/ThemeProvider';\n+import ReinventionWordmark from '../icons/REINVENTION.AI.png';\n import { ROUTE_PATHS } from '../router/routes';\n import { useNotificationStore } from '../stores/notificationStore';\n import { img } from '../utils/assets';\n-\n-import ReinventionWordmark from '../icons/REINVENTION.AI.png';\n interface HeaderProps {\n   isFixed?: boolean;\n   className?: string;",
      },
      {
        sha: "9a4b7863a1f06ca27db3be38ef14fb86acb4c4d0",
        filename:
          "packages/canvas/web/src/components/dashboard/MarketplaceDashboard.tsx",
        status: "modified",
        raw_url:
          "https://github.com/Accenture-NEU/312826_Reinvention.AI/raw/e0a8d6342603f8592e470b0b41fc802ff6680c04/packages%2Fcanvas%2Fweb%2Fsrc%2Fcomponents%2Fdashboard%2FMarketplaceDashboard.tsx",
        patch:
          "@@ -1,8 +1,7 @@\n import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';\n-import { Link, useLocation } from 'react-router-dom';\n import { IoBookmarkOutline } from 'react-icons/io5';\n+import { Link, useLocation } from 'react-router-dom';\n \n-import FolderOpenIcon from '../../icons/folder-green.svg';\n import {\n   fetchFavorites,\n   fetchListProjects,\n@@ -13,13 +12,15 @@ import {\n   type ListProjectItem,\n   type ListProjectItemWithMetadata,\n } from '../../api/session-api';\n-import { useAuth } from '../../auth/hooks/useAuth';\n import { getStoredUserData } from '../../auth/authUtils';\n+import { useAuth } from '../../auth/hooks/useAuth';\n import { useOpenFavoriteNavigation } from '../../hooks/useOpenFavoriteNavigation';\n+import FolderOpenIcon from '../../icons/folder-green.svg';\n import {\n   useMarketplaceAgentsStore,\n   type MarketplaceAgentRecord,\n } from '../../stores/marketplaceAgentsStore';\n+\n import {\n   buildMarketplaceDashboardStatsFromAgents,\n   countForSummaryStat,\n@@ -529,7 +530,7 @@ export const MarketplaceDashboard: React.FC = () => {\n         const filtered = rows.filter((r) => r.is_favorite);\n         if (import.meta.env.DEV && filtered.length > 0) {\n           const sample = filtered[0];\n-          console.debug(\n+          console.info(\n             '[MarketplaceDashboard] /v1/favorites first item keys (expect project_name, description, client_name when API is enriched):',\n             Object.keys(sample as unknown as Record<string, unknown>),\n           );",
      },
      {
        sha: "778dd1b543ba0eefa3d42a08fc0092289e6e2079",
        filename: "packages/canvas/web/src/pages/LoginPage.tsx",
        status: "modified",
        raw_url:
          "https://github.com/Accenture-NEU/312826_Reinvention.AI/raw/e0a8d6342603f8592e470b0b41fc802ff6680c04/packages%2Fcanvas%2Fweb%2Fsrc%2Fpages%2FLoginPage.tsx",
        patch:
          "@@ -4,11 +4,10 @@ import { Link, Navigate } from 'react-router-dom';\n \n import { useAuth } from '../auth/hooks/useAuth';\n import Loader from '../components/Loader';\n+import ReinventionWordmark from '../icons/REINVENTION.AI.png';\n import { ROUTE_PATHS } from '../router/routes';\n import { img } from '../utils/assets';\n \n-import ReinventionWordmark from '../icons/REINVENTION.AI.png';\n-\n const LoginPage: React.FC = () => {\n   const { login, status, isAuthenticated } = useAuth();\n ",
      },
    ],
  };

  const [diffOriginalContent, setDiffOriginalContent] = useState<string | null>(
    null,
  );
  const [diffModifiedContent, setDiffModifiedContent] = useState<string | null>(
    null,
  );
  // List of changed files (merged from both commits)
  const [diffFiles, setDiffFiles] = useState<DiffSidebarFile[]>([]);
  const [selectedDiffFilename, setSelectedDiffFilename] = useState<
    string | null
  >(null);
  const [isComparingCommits, setIsComparingCommits] = useState(false);
  const [isLoadingDiffFile, setIsLoadingDiffFile] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [branchCommitShas, setBranchCommitShas] =
    useState<BranchCommitShasResponse | null>(null);
  const [expandedFolderPaths, setExpandedFolderPaths] = useState<Set<string>>(
    new Set(),
  );

  const [openStepMenuKey, setOpenStepMenuKey] = useState<string | null>(null);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [hasUnsubmittedJourneyChanges, setHasUnsubmittedJourneyChanges] =
    useState<boolean | undefined>(undefined);
  const [isPublishingTemplate, setIsPublishingTemplate] = useState(false);
  const isPublishingRef = useRef(false);
  const draftPutInFlightCountRef = useRef(0);
  const [isDraftPutInFlight, setIsDraftPutInFlight] = useState(false);
  const [isPublishTemplateDialogOpen, setIsPublishTemplateDialogOpen] =
    useState(false);
  const [isTemplateDetailsReadOnly, setIsTemplateDetailsReadOnly] =
    useState(false);
  const [readOnlyTemplateContext, setReadOnlyTemplateContext] =
    useState<TemplateContext | null>(null);
  const [
    isPublishTemplateSuccessDialogOpen,
    setIsPublishTemplateSuccessDialogOpen,
  ] = useState(false);
  const [isPrivatePublishSuccess, setIsPrivatePublishSuccess] =
    useState(false);
  const [duplicateTemplateError, setDuplicateTemplateError] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [emDuplicateCheck, setEmDuplicateCheck] = useState<
    import("../../api/session-api").TemplateDuplicateCheckResult | null
  >(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
  const [publishTemplateStep, setPublishTemplateStep] =
    useState<PublishTemplateStep>("description");
  const [adminUsers, setAdminUsers] = useState<UserItem[]>([]);
  const [isLoadingAdminUsers, setIsLoadingAdminUsers] = useState(false);
  const [existingTemplateNames, setExistingTemplateNames] = useState<string[]>(
    [],
  );
  const [publishTemplateForm, setPublishTemplateForm] =
    useState<PublishTemplateFormState>({
      templateName: "",
      templateDescription: "",
      visibility: "private",
      tags: [],
      ticket_type: [],
      tower: [],
      sub_type: [],
      tech_cluster: [],
      compliance: [],
      environment: [],
      support_tier: [],
      criticality: [],
      geography: [],
      autonomy_gate: [],
      adminUserId: "",
    });
  const moreOptionsButtonRef = useRef<HTMLButtonElement>(null);
  const [showTemplateError, setShowTemplateError] = useState<{
    show: boolean;
    errorType: "none" | "warning" | "error";
    errorMsg: string;
  }>({ show: false, errorType: "none", errorMsg: "" });

  const location = useLocation();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();

  const refreshRepublishEligibility = useCallback(async () => {
    if (!currTemplateId) {
      setHasUnsubmittedJourneyChanges(undefined);
      return;
    }

    try {
      const detail = await getJourneyTemplateDetails(currTemplateId);
      setHasUnsubmittedJourneyChanges(
        detail.has_unsubmitted_journey_changes ?? undefined,
      );
    } catch {
      // Do not block the menu on a refresh failure; publish-for-review still
      // performs the same authoritative check on the backend.
      setHasUnsubmittedJourneyChanges(undefined);
    }
  }, [currTemplateId]);

  useEffect(() => {
    if (!isHeaderMenuOpen) return;
    void refreshRepublishEligibility();
  }, [isHeaderMenuOpen, refreshRepublishEligibility]);

  useEffect(() => {
    const handler = (e: Event) => {
      const ctx = (e as CustomEvent).detail as TemplateContext | null;
      setReadOnlyTemplateContext(ctx ?? null);
      setIsTemplateDetailsReadOnly(true);
      setPublishTemplateStep("description");
      setEmDuplicateCheck(null);
      setIsCheckingDuplicate(false);
      setShowTemplateError({ show: false, errorType: "none", errorMsg: "" });
      setDuplicateTemplateError(null);
      setIsPublishTemplateDialogOpen(true);
    };
    window.addEventListener("open-template-details-dialog", handler);
    return () =>
      window.removeEventListener("open-template-details-dialog", handler);
  }, []);

  // Generated by GitHub Copilot
  const beginDraftPutTracking = useCallback(() => {
    draftPutInFlightCountRef.current += 1;
    setIsDraftPutInFlight(true);
  }, []);

  // Generated by GitHub Copilot
  const endDraftPutTracking = useCallback(() => {
    draftPutInFlightCountRef.current = Math.max(
      0,
      draftPutInFlightCountRef.current - 1,
    );
    if (draftPutInFlightCountRef.current === 0) {
      setIsDraftPutInFlight(false);
    }
  }, []);

  const openPublishTemplateDialog = useCallback(() => {
    if (isDraftPutInFlight) {
      onShowNotificationToast?.({
        title: "Please wait",
        message:
          "Journey changes are still being saved. Publish is available once save finishes.",
        variant: "info",
      });
      return;
    }

    const draftRecord = currentDocument as unknown as Record<string, unknown>;
    const draftJourneyTitle =
      typeof draftRecord.journey_title === "string"
        ? draftRecord.journey_title.trim()
        : "";
    const currentDocWorkflow = currentDocument.workflow as
      | { description?: string | null }
      | undefined;
    const storeDocWorkflow =
      (storeDocument?.workflow as
        | { description?: string | null }
        | undefined) ?? undefined;
    const docWorkflow =
      (document?.workflow as { description?: string | null } | undefined) ??
      undefined;
    const resolvedTemplateDescription =
      currentDocument.journey_description?.trim() ||
      currentDocWorkflow?.description?.trim() ||
      storeDocument?.journey_description?.trim() ||
      storeDocWorkflow?.description?.trim() ||
      document?.journey_description?.trim() ||
      docWorkflow?.description?.trim() ||
      "";
    setPublishTemplateForm((prev) => ({
      ...prev,
      templateName:
        journeyTitle?.trim() || draftJourneyTitle || prev.templateName || "",
      templateDescription:
        resolvedTemplateDescription || prev.templateDescription || "",
    }));
    setPublishTemplateStep("description");
    setDuplicateTemplateError(null);
    setEmDuplicateCheck(null);
    setIsCheckingDuplicate(false);
    setShowTemplateError({ show: false, errorType: "none", errorMsg: "" });
    setIsTemplateDetailsReadOnly(false);
    setReadOnlyTemplateContext(null);
    setIsPublishTemplateDialogOpen(true);
  }, [
    currentDocument,
    storeDocument,
    document,
    isDraftPutInFlight,
    journeyTitle,
    onShowNotificationToast,
  ]);

  const handlePublishTemplate = useCallback(async () => {
    setShowTemplateError({ show: false, errorType: "none", errorMsg: "" });
    if (isPublishingRef.current) return;
    if (isDraftPutInFlight) {
      setShowTemplateError({
        show: true,
        errorType: "warning",
        errorMsg:
          "Journey changes are still being saved. Publish is available once save finishes.",
      });
      return;
    }

    // Force-refresh draft before publish so the template uses the most recent draft_id.
    if (journeyId) {
      try {
        await getJourneyDraft(journeyId);
      } catch {
        setShowTemplateError({
          show: true,
          errorType: "error",
          errorMsg:
            "Unable to refresh latest draft. Please retry once the draft is loaded.",
        });
        return;
      }
    }

    const latestDraftId = useCanvasSessionStore.getState().draftId ?? draftId;
    if (!latestDraftId) {
      setShowTemplateError({
        show: true,
        errorType: "error",
        errorMsg: "Draft ID is not available yet. Please save and try again.",
      });
      return;
    }

    const templateName =
      publishTemplateForm.templateName.trim() || journeyTitle?.trim();
    const templateDescription = publishTemplateForm.templateDescription.trim();

    if (!templateName || !templateDescription) {
      setShowTemplateError({
        show: true,
        errorType: "error",
        errorMsg: "Template name and description are required.",
      });
      return;
    }

    if (
      existingTemplateNames.some(
        (n) => n.toLowerCase() === templateName.toLowerCase(),
      )
    ) {
      setShowTemplateError({
        show: true,
        errorType: "error",
        errorMsg:
          "A template with this name already exists. Please rename it and try again.",
      });
      return;
    }

    if (
      publishTemplateForm.visibility === "public" &&
      !publishTemplateForm.adminUserId
    ) {
      setShowTemplateError({
        show: true,
        errorType: "error",
        errorMsg: "Select an Admin User to publish a public template.",
      });
      return;
    }

    const approverUser = adminUsers.find(
      (user) => user.user_id === publishTemplateForm.adminUserId,
    );

    // --- Duplicate check (single call, once all fields are available) ---
    if (!emDuplicateCheck) {
      setIsCheckingDuplicate(true);
      try {
        const { checkTemplateDuplicate } =
          await import("../../api/session-api");
        const dupResult = await checkTemplateDuplicate({
          template: {
            template_name: templateName ?? "",
            template_description: templateDescription,
            tags: {
              ticket_type: publishTemplateForm.ticket_type,
              tower: publishTemplateForm.tower,
              sub_type: publishTemplateForm.sub_type,
              tech_cluster: publishTemplateForm.tech_cluster,
              compliance: publishTemplateForm.compliance,
              environment: publishTemplateForm.environment,
              support_tier: publishTemplateForm.support_tier,
              criticality: publishTemplateForm.criticality,
              geography: publishTemplateForm.geography,
              autonomy_gate: publishTemplateForm.autonomy_gate,
            },
          },
        });

        // Re-read draft right after duplicate-check so publish uses the
        // freshest draft id available at this point.
        if (journeyId) {
          try {
            await getJourneyDraft(journeyId);
          } catch {
            setShowTemplateError({
              show: true,
              errorType: "error",
              errorMsg:
                "Unable to refresh latest draft after duplicate check. Please retry.",
            });
            setIsCheckingDuplicate(false);
            return;
          }
        }

        setEmDuplicateCheck(dupResult);
        setIsCheckingDuplicate(false);
        if (dupResult.duplicate_found) {
          setShowTemplateError({
            show: true,
            errorType: isDuplicateBlocked(dupResult) ? "error" : "warning",
            errorMsg:
              "A similar template already exists. Please review it before publishing.",
          });
          // First click only performs duplicate check. For warn-only thresholds,
          // user must click Publish again to confirm and proceed.
          if (isDuplicateBlocked(dupResult)) {
            // Block publish — warning is shown
            return;
          }
          return;
        }
      } catch (error) {
        setIsCheckingDuplicate(false);
        setShowTemplateError({
          show: true,
          errorType: "error",
          errorMsg:
            error instanceof Error
              ? error.message
              : "Something went wrong while checking for duplicate templates. Please try again in a few moments.",
        });
        return;
      }
    } else if (isDuplicateBlocked(emDuplicateCheck)) {
      // Already checked and score is too high — block
      return;
    }

    const publishDraftId = useCanvasSessionStore.getState().draftId ?? draftId;
    if (!publishDraftId) {
      setShowTemplateError({
        show: true,
        errorType: "error",
        errorMsg: "Draft ID is not available yet. Please save and try again.",
      });
      return;
    }

    const payload: SaveJourneyTemplateRequest = {
      draft_id: publishDraftId,
      ...(activeSourceJourneyVersionId && {
        source_journey_version_id: activeSourceJourneyVersionId,
      }),
      template_name: templateName,
      template_description: templateDescription,
      tags: publishTemplateForm.tags,
      ticket_type: publishTemplateForm.ticket_type.length
        ? publishTemplateForm.ticket_type
        : null,
      tower: publishTemplateForm.tower.length
        ? publishTemplateForm.tower
        : null,
      sub_type: publishTemplateForm.sub_type.length
        ? publishTemplateForm.sub_type
        : null,
      tech_cluster: publishTemplateForm.tech_cluster.length
        ? publishTemplateForm.tech_cluster
        : null,
      compliance: publishTemplateForm.compliance.length
        ? publishTemplateForm.compliance
        : null,
      environment: publishTemplateForm.environment.length
        ? publishTemplateForm.environment
        : null,
      support_tier: publishTemplateForm.support_tier.length
        ? publishTemplateForm.support_tier
        : null,
      criticality: publishTemplateForm.criticality.length
        ? publishTemplateForm.criticality
        : null,
      geography: publishTemplateForm.geography.length
        ? publishTemplateForm.geography
        : null,
      autonomy_gate: publishTemplateForm.autonomy_gate.length
        ? publishTemplateForm.autonomy_gate
        : null,
      visibility: publishTemplateForm.visibility,
      ...(publishTemplateForm.visibility === "public" &&
        publishTemplateForm.adminUserId && {
          approver_id: publishTemplateForm.adminUserId,
          approver_name: approverUser?.name || approverUser?.email || "",
        }),
      template_type: "journey",
    };

    isPublishingRef.current = true;
    setIsPublishingTemplate(true);
    try {
      const result = await saveJourneyTemplate(payload);
      const templateId = result.template_id;
      setIsPublishTemplateDialogOpen(false);
      setIsPrivatePublishSuccess(publishTemplateForm.visibility === "private");
      setIsPublishTemplateSuccessDialogOpen(true);

      window.dispatchEvent(
        new CustomEvent("canvas-template-published", {
          detail: {
            templateId,
            chatSessionId,
            templateName:
              publishTemplateForm.templateName.trim() || journeyTitle?.trim(),
            templateDescription: publishTemplateForm.templateDescription.trim(),
            visibility: publishTemplateForm.visibility,
            tags: publishTemplateForm.tags,
          },
        }),
      );
    } catch (error) {
      console.log(error);
      if (error instanceof DuplicateJourneyTemplateError) {
        setIsPublishTemplateDialogOpen(false);
        onShowNotificationToast?.({
          title: "Template already exists",
          message: `"${error.existingTemplateName}" has already been submitted from this journey. View it in My Templates.`,
          variant: "error",
        });
      } else {
        setShowTemplateError({
          show: true,
          errorType: "error",
          errorMsg:
            error instanceof Error
              ? error.message
              : "Could not publish template. Please try again.",
        });
      }
    } finally {
      isPublishingRef.current = false;
      setIsPublishingTemplate(false);
    }
  }, [
    draftId,
    activeSourceJourneyVersionId,
    currentDocument,
    getJourneyDraft,
    isDraftPutInFlight,
    publishTemplateForm,
    journeyTitle,
    onShowNotificationToast,
    journeyId,
    chatSessionId,
    projectId,
    emDuplicateCheck,
    adminUsers,
    existingTemplateNames,
    currTemplateId,
    templateStatus,
  ]);

  const handlePublishTemplateFormChange = useCallback(
    (next: Partial<PublishTemplateFormState>) => {
      setPublishTemplateForm((prev) => ({ ...prev, ...next }));
    },
    [],
  );

  const onRepublishTemplate = useCallback(async () => {
    setIsPublishingTemplate(true);
    try {
      const result = await republishJourneyTemplate(currTemplateId);
      const templateId = result.template_id;
      onShowNotificationToast?.({
        title: "Template submitted",
        message: "Your template has been sent for approval successfully.",
        variant: "success",
      });

      window.dispatchEvent(
        new CustomEvent("canvas-template-published", {
          detail: {
            templateId,
            chatSessionId,
            templateName:
              publishTemplateForm.templateName.trim() || journeyTitle?.trim(),
            templateDescription: publishTemplateForm.templateDescription.trim(),
            visibility: publishTemplateForm.visibility,
            tags: publishTemplateForm.tags,
            // A re-submitted template is back in the review workflow. Mark
            // the existing creator chat as non-editable so AppShell renders
            // the Pending Approval status bar and withdrawal action.
            chatSessionType: "template-noedit",
            // Re-submitting after rejection or from a published state can be
            // identified immediately, without waiting for the template-details
            // refresh that restores the prior rejection comment.
            isResubmission: templateStatus === "Rejected" || templateStatus === "Published",
          },
        }),
      );
    } catch (error) {
      onShowNotificationToast?.({
        title: "Publish failed",
        message:
          error instanceof Error
            ? error.message
            : "Could not publish template. Please try again.",
        variant: "error",
      });
    } finally {
      setIsPublishingTemplate(false);
    }
  }, [
    chatSessionId,
    currTemplateId,
    journeyTitle,
    onShowNotificationToast,
    publishTemplateForm,
  ]);

  useEffect(() => {
    if (isCollabChat) {
      setIsHeaderMenuOpen(false);
    }
  }, [isCollabChat]);

  useEffect(() => {
    if (!isPublishTemplateDialogOpen) return;
    let cancelled = false;

    setIsLoadingAdminUsers(true);
    listUsers()
      .then((users) => {
        if (!cancelled) {
          // // Get current user ID to filter from admin users list
          // const currentUser = authUser || getCurrentUser();
          // const currentUserId = currentUser?.id;
          // const currentUserEmail = currentUser?.email?.toLowerCase();
          // if (!currentUserId && !currentUserEmail) {
          //   // If we can't identify the current user, show all users
            setAdminUsers(users);
          // } else {
          //   // Filter out the current user (template creator) from the admin users list
          //   const filteredUsers = users.filter((user) => {
          //     const userIdLower = user.user_id?.toLowerCase();
          //     const userEmailLower = user.email?.toLowerCase();
          //     const requesterIdLower = currentUserId?.toLowerCase();
          //     const requesterEmailLower = currentUserEmail;

          //     // Exclude if user ID matches
          //     if (requesterIdLower && userIdLower === requesterIdLower) {
          //       return false;
          //     }

          //     // Exclude if email matches (case-insensitive)
          //     if (
          //       requesterEmailLower &&
          //       userEmailLower === requesterEmailLower
          //     ) {
          //       return false;
          //     }

          //     return true;
          //   });

          //   setAdminUsers(filteredUsers);
          // }
        }
      })
      .catch((error) => {
        if (!cancelled) {
          onShowNotificationToast?.({
            title: "Users load failed",
            message:
              error instanceof Error ? error.message : "Could not load users.",
            variant: "error",
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingAdminUsers(false);
        }
      });

    Promise.all([
      fetchJourneyTemplates({ templateType: "journey", pageSize: 100 }),
      fetchJourneyTemplates({
        templateType: "journey",
        pageSize: 100,
        myTemplates: true,
      }),
    ])
      .then(([allRes, myRes]) => {
        if (!cancelled) {
          const names = new Set<string>();
          for (const t of [...allRes.items, ...myRes.items]) {
            if (t.template_name) names.add(t.template_name);
          }
          setExistingTemplateNames(Array.from(names));
        }
      })
      .catch((err) =>
        console.warn(
          "[PublishTemplate] Failed to fetch existing template names:",
          err,
        ),
      );

    return () => {
      cancelled = true;
    };
  }, [
    isPublishTemplateDialogOpen,
    listUsers,
    onShowNotificationToast,
    authUser,
  ]);

  useEffect(() => {
    setHasReceivedSystemStreamResponse(false);
    setIsPlanApprovedInSession(false);
    setLiveExecutionState("idle");
  }, [chatSessionId, journeyId]);

  useEffect(() => {
    const handleSystemEvent = (event: Event) => {
      const customEvent = event as CustomEvent<Record<string, unknown>>;
      const detail = customEvent.detail ?? {};
      const targetChatSessionId =
        typeof detail.chatSessionId === "string" ? detail.chatSessionId : null;

      if (
        targetChatSessionId &&
        chatSessionId &&
        targetChatSessionId !== chatSessionId
      ) {
        return;
      }

      setHasReceivedSystemStreamResponse(true);

      // Plan Approved is emitted only after the backend has processed the
      // approval. IH does not reliably include the companion `status` field
      // in every live event, so the event status itself is the UI signal.
      if (detail.eventStatus === "Plan Approved") {
        setIsPlanApprovedInSession(true);
      }

      // Track live execution lifecycle so the toolbar / Add Activity controls
      // disable on run start and re-enable on run completion.
      const eventName = typeof detail.event === "string" ? detail.event : "";
      const eventStatus =
        typeof detail.eventStatus === "string" ? detail.eventStatus : "";
      if (
        eventName === "journey_run_started" ||
        eventStatus === "journey_run_started"
      ) {
        setLiveExecutionState("running");
      } else if (
        eventName === "journey_run_completed" ||
        eventStatus === "journey_run_completed" ||
        eventName === "journey_run_failed" ||
        eventStatus === "journey_run_failed"
      ) {
        setLiveExecutionState("done");
      }

      // ── Journey lifecycle: drive Run/Pause/Resume button from stream events ──
      // This ensures the button state is correct regardless of whether execution
      // was started from the Run button or from the chat panel.
      const evName = detail.event as string | undefined;
      const evStatus = detail.eventStatus as string | undefined;

      if (
        evName === "journey_run_started" ||
        evStatus === "journey_run_started"
      ) {
        setIsExecutingRun(true);
        setIsExecutionPaused(false);
        setIsPausePending(false);
        setIsResumePending(false);
      }

      if (
        evName === "journey_run_completed" ||
        evStatus === "journey_run_completed" ||
        evName === "journey_run_failed" ||
        evStatus === "journey_run_failed"
      ) {
        setIsExecutingRun(false);
        setIsExecutionPaused(false);
        setIsPausePending(false);
        setIsResumePending(false);
      }

      if (
        evName === "journey_run_paused" ||
        evStatus === "journey_run_paused"
      ) {
        // IH confirmed pause — clear pending state and show Resume.
        setIsExecutingRun(true);
        setIsExecutionPaused(true);
        setIsPausePending(false);
      }

      if (
        evName === "journey_run_resumed" ||
        evStatus === "journey_run_resumed"
      ) {
        // IH confirmed resume — clear pending state and show Pause.
        setIsExecutingRun(true);
        setIsExecutionPaused(false);
        setIsResumePending(false);
      }
    };

    window.addEventListener("llm-system-event", handleSystemEvent);
    return () => {
      window.removeEventListener("llm-system-event", handleSystemEvent);
    };
  }, [chatSessionId]);

  const diffFileTree = useMemo<DiffTreeNode[]>(() => {
    const root: DiffTreeNode[] = [];

    const findOrCreateFolder = (
      nodes: DiffTreeNode[],
      name: string,
      fullPath: string,
    ) => {
      const existing = nodes.find(
        (candidate) => !candidate.isFile && candidate.name === name,
      );
      if (existing) {
        return existing;
      }

      const created: DiffTreeNode = {
        name,
        fullPath,
        isFile: false,
        children: [],
      };
      nodes.push(created);
      return created;
    };

    const sortedFiles = [...diffFiles].sort((left, right) =>
      left.filename.localeCompare(right.filename),
    );

    sortedFiles.forEach((file) => {
      const segments = file.filename.split("/").filter(Boolean);
      if (segments.length === 0) return;

      let currentNodes = root;
      let currentPath = "";

      segments.forEach((segment, index) => {
        currentPath = currentPath ? `${currentPath}/${segment}` : segment;
        const isLeaf = index === segments.length - 1;

        if (isLeaf) {
          currentNodes.push({
            name: segment,
            fullPath: file.filename,
            isFile: true,
            file,
            children: [],
          });
          return;
        }

        const folder = findOrCreateFolder(currentNodes, segment, currentPath);
        currentNodes = folder.children;
      });
    });

    return root;
  }, [diffFiles]);

  const allFolderPaths = useMemo(() => {
    const folderPaths: string[] = [];
    const walk = (nodes: DiffTreeNode[]) => {
      nodes.forEach((node) => {
        if (!node.isFile) {
          folderPaths.push(node.fullPath);
          if (node.children.length > 0) {
            walk(node.children);
          }
        }
      });
    };

    walk(diffFileTree);
    return folderPaths;
  }, [diffFileTree]);

  useEffect(() => {
    setExpandedFolderPaths(new Set(allFolderPaths));
  }, [allFolderPaths]);

  const getDiffStatusBadge = useCallback((status: string) => {
    const normalized = status.toLowerCase();
    if (normalized === "added") return { label: "A", color: "#22c55e" };
    if (normalized === "removed") return { label: "D", color: "#ef4444" };
    if (normalized === "renamed") return { label: "R", color: "#a855f7" };
    return { label: "M", color: "#eab308" };
  }, []);

  const toggleDiffFolder = useCallback((folderPath: string) => {
    setExpandedFolderPaths((previous) => {
      const next = new Set(previous);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  }, []);

  const _parsePatchToSideBySide = useCallback((patch: string) => {
    const originalLines: string[] = [];
    const modifiedLines: string[] = [];

    patch.split("\n").forEach((line) => {
      if (line.startsWith("@@")) {
        return;
      }
      if (line.startsWith("\\ No newline at end of file")) {
        return;
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        originalLines.push("");
        modifiedLines.push(line.slice(1));
        return;
      }
      if (line.startsWith("-") && !line.startsWith("---")) {
        originalLines.push(line.slice(1));
        modifiedLines.push("");
        return;
      }
      if (line.startsWith(" ")) {
        const content = line.slice(1);
        originalLines.push(content);
        modifiedLines.push(content);
        return;
      }

      originalLines.push(line);
      modifiedLines.push(line);
    });

    return {
      original: originalLines.join("\n"),
      modified: modifiedLines.join("\n"),
    };
  }, []);

  const _buildMissingContent = useCallback(
    (file: DiffCommitFile | undefined, label: "Base" | "Head") => {
      if (!file) {
        return `// ${label}: file not present in this commit`;
      }
      return `// ${label}: ${file.filename}\n// No patch available in commit response.`;
    },
    [],
  );

  const fetchContentAtRef = useCallback(async (path: string, ref: string) => {
    const accessToken = getAccessToken();
    const endpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(
      DIFF_REPO_OWNER,
    )}/${encodeURIComponent(DIFF_REPO_NAME)}/contents/${path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/")}?ref=${encodeURIComponent(ref)}`;

    const response = await authFetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      credentials: "include",
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      await parseAndThrowApiError(response);
    }

    const data = (await response.json()) as DiffContentResponse;
    return data.type === "file" ? (data.content ?? "") : null;
  }, []);

  const handleSelectDiffFile = useCallback(
    async (filename: string, filesOverride?: typeof diffFiles) => {
      const fileList = filesOverride ?? diffFiles;
      const fileInfo = fileList.find((f) => f.filename === filename);
      if (!fileInfo) return;

      setSelectedDiffFilename(filename);
      setDiffError(null);
      setDiffOriginalContent(null);
      setDiffModifiedContent(null);
      setIsLoadingDiffFile(true);

      try {
        if (!branchCommitShas) {
          return;
        }

        const basePath = fileInfo.previous_filename || fileInfo.filename;
        const headPath = fileInfo.filename;

        const [baseContent, headContent] = await Promise.all([
          branchCommitShas.previous_commit_sha
            ? fetchContentAtRef(basePath, branchCommitShas.previous_commit_sha)
            : Promise.resolve(null),
          fetchContentAtRef(headPath, branchCommitShas.current_commit_sha),
        ]);

        setDiffOriginalContent(
          baseContent ??
            `// Base: ${basePath}\n// File not present in this commit.`,
        );
        setDiffModifiedContent(
          headContent ??
            `// Head: ${headPath}\n// File not present in this commit.`,
        );
      } catch (err) {
        setDiffError(
          err instanceof Error ? err.message : "Failed to load file diff.",
        );
      } finally {
        setIsLoadingDiffFile(false);
      }
    },
    [branchCommitShas, diffFiles, fetchContentAtRef],
  );

  const handleCompareCommits = useCallback(
    async (commitShas: BranchCommitShasResponse) => {
      setIsComparingCommits(true);
      setDiffError(null);
      setDiffFiles([]);
      setSelectedDiffFilename(null);
      setDiffOriginalContent(null);
      setDiffModifiedContent(null);

      try {
        if (!commitShas) {
          return;
        }

        if (!commitShas.previous_commit_sha) {
          setDiffError(
            "Previous commit SHA not available (may be the first commit).",
          );
          return;
        }

        // Fetch base commit (previous_commit_sha)
        const baseEndpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(
          DIFF_REPO_OWNER,
        )}/${encodeURIComponent(
          DIFF_REPO_NAME,
        )}/commits/${encodeURIComponent(commitShas.previous_commit_sha)}`;

        const baseResponse = await authFetch(baseEndpoint, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${await getAccessToken()}`,
          },
        });

        if (!baseResponse.ok) {
          await parseAndThrowApiError(baseResponse);
        }

        const baseData = (await baseResponse.json()) as DiffCommitResponse;

        // Fetch head commit (current_commit_sha)
        const headEndpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(
          DIFF_REPO_OWNER,
        )}/${encodeURIComponent(
          DIFF_REPO_NAME,
        )}/commits/${encodeURIComponent(commitShas.current_commit_sha)}`;

        const headResponse = await authFetch(headEndpoint, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${await getAccessToken()}`,
          },
        });

        if (!headResponse.ok) {
          await parseAndThrowApiError(headResponse);
        }

        const headData = (await headResponse.json()) as DiffCommitResponse;

        const baseFilesMap = new Map<string, DiffCommitFile>();
        baseData.files.forEach((file) => baseFilesMap.set(file.filename, file));

        const headFilesMap = new Map<string, DiffCommitFile>();
        headData.files.forEach((file) => headFilesMap.set(file.filename, file));

        const allFilenames = new Set([
          ...baseData.files.map((file) => file.filename),
          ...headData.files.map((file) => file.filename),
        ]);

        const mergedFiles: DiffSidebarFile[] = [];

        for (const filename of allFilenames) {
          const baseFile = baseFilesMap.get(filename);
          const headFile = headFilesMap.get(filename);

          if (baseFile && headFile) {
            mergedFiles.push({
              filename,
              status: headFile.status || "modified",
              previous_filename: headFile.previous_filename,
              baseRawUrl: baseFile.raw_url,
              headRawUrl: headFile.raw_url,
            });
          } else if (!baseFile && headFile) {
            mergedFiles.push({
              filename,
              status: "added",
              previous_filename: headFile.previous_filename,
              headRawUrl: headFile.raw_url,
            });
          } else if (baseFile && !headFile) {
            mergedFiles.push({
              filename,
              status: "removed",
              previous_filename: baseFile.previous_filename,
              baseRawUrl: baseFile.raw_url,
            });
          }
        }

        if (mergedFiles.length === 0) {
          setDiffError("No changed files found between the selected commits.");
          return;
        }

        setDiffFiles(mergedFiles);
        await handleSelectDiffFile(mergedFiles[0].filename, mergedFiles);
      } catch (err) {
        setDiffError(
          err instanceof Error ? err.message : "Failed to load commit diff.",
        );
      } finally {
        setIsComparingCommits(false);
      }
    },
    [handleSelectDiffFile],
  );

  const fetchBranchCommitShas = useCallback(async () => {
    const endpoint = `${API_BASE_URL}/v1/repos/${encodeURIComponent(
      DIFF_REPO_OWNER,
    )}/${encodeURIComponent(DIFF_REPO_NAME)}/branches/commit-shas?branch=${encodeURIComponent(
      DIFF_BRANCH_NAME,
    )}`;

    const response = await authFetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      credentials: "include",
    });

    if (!response.ok) {
      await parseAndThrowApiError(response);
    }

    const data = (await response.json()) as BranchCommitShasResponse;
    setBranchCommitShas(data);
    return data;
  }, []);

  // Kept-for-future entry point into the Diff tab. The visible "Diff"
  // button (above "Collapse all") and the corresponding tab in the tab
  // bar were removed by request, which leaves this handler — and its
  // dependencies (`fetchBranchCommitShas`, `handleCompareCommits`) and
  // the `activeTab === "diff"` JSX panel below — orphaned but
  // intentionally preserved so the feature can be re-wired without
  // resurrecting from git. The leading underscore is the project's
  // ESLint-sanctioned marker for intentionally-unused identifiers
  // (`Allowed unused vars must match /^_/u`).
  const _handleOpenDiffTab = useCallback(async () => {
    setDiffError(null);

    try {
      const commitShas = await fetchBranchCommitShas();
      await handleCompareCommits(commitShas);
    } catch (err) {
      setDiffError(
        err instanceof Error ? err.message : "Failed to load Diff details.",
      );
    }
  }, [fetchBranchCommitShas, handleCompareCommits]);

  // Sync local state with prop (initial load).
  // Clone the prop so currentDocument never aliases hook/cache state (shared refs
  // caused the canvas to go blank on dev after GET /drafts). Skip incoming props
  // with no phases so a transient EMPTY_V3_DOCUMENT (e.g. when journeyId is
  // briefly undefined during stream / location change) does not wipe streamed
  // content or blank an already-populated canvas.
  useEffect(() => {
    if ((document?.phases?.length ?? 0) > 0) {
      setCurrentDocument((previous) => {
        const next = migrateToV3({
          phases: document.phases?.map((phase) => ({ ...phase })),
          steps: (document as unknown as StrategyFlowDocument).steps?.map(
            (step) => ({
              ...step,
            }),
          ),
          edges: document.edges,
          workflow: document.workflow,
          execution: document.execution,
          journey_description: document.journey_description,
        });
        const prevStepCount = (previous?.phases ?? []).reduce(
          (total, phase) =>
            total +
            (phase.subPhases ?? []).reduce(
              (subTotal, subPhase) => subTotal + (subPhase.steps?.length ?? 0),
              0,
            ),
          0,
        );
        const nextStepCount = (next?.phases ?? []).reduce(
          (total, phase) =>
            total +
            (phase.subPhases ?? []).reduce(
              (subTotal, subPhase) => subTotal + (subPhase.steps?.length ?? 0),
              0,
            ),
          0,
        );
        if (prevStepCount > 0 && nextStepCount === 0) {
          return previous;
        }
        // Skip prop-driven updates when only the step count is unchanged.
        // Follow-up chat streams refetch the same-shaped draft and replacing
        // currentDocument re-triggers React Flow layout without new content,
        // which caused section nodes to stick at visibility:hidden. Content
        // edits that keep the same step count are applied via in-view CRUD.
        // Exception: allow updates when step IDs have changed (e.g. backend
        // assigned real UUIDs to locally-created draft steps), so that step
        // node clicks pass the correct ID to the panel open/cleanup logic.
        if (prevStepCount > 0 && prevStepCount === nextStepCount) {
          const prevStepIds = new Set(
            (previous?.phases ?? []).flatMap((p) =>
              (p.subPhases ?? []).flatMap((sp) =>
                (sp.steps ?? []).map((s) => s.id).filter(Boolean),
              ),
            ),
          );
          const nextStepIds = (next?.phases ?? []).flatMap((p) =>
            (p.subPhases ?? []).flatMap((sp) =>
              (sp.steps ?? []).map((s) => s.id).filter(Boolean),
            ),
          );
          const hasIdChanges = nextStepIds.some(
            (id) => id && !prevStepIds.has(id),
          );
          // Also detect title changes: same IDs but renamed steps (e.g. version
          // history where "Code optimisation" becomes "Documentation" on the same UUID).
          const prevTitleById = new Map(
            (previous?.phases ?? []).flatMap((p) =>
              (p.subPhases ?? []).flatMap((sp) =>
                (sp.steps ?? [])
                  .filter((s) => s.id)
                  .map((s) => [s.id, s.title] as const),
              ),
            ),
          );
          const hasTitleChanges = (next?.phases ?? []).some((p) =>
            (p.subPhases ?? []).some((sp) =>
              (sp.steps ?? []).some(
                (s) =>
                  s.id &&
                  prevTitleById.has(s.id) &&
                  prevTitleById.get(s.id) !== s.title,
              ),
            ),
          );
          if (!hasIdChanges && !hasTitleChanges) {
            return previous;
          }
        }
        return next;
      });
      return;
    }
    setCurrentDocument((previous) => {
      if ((previous?.phases?.length ?? 0) > 0) {
        return previous;
      }
      return document;
    });
  }, [document]);

  // After PUT stream completes, useUpdateJourneyDraft refetches GET /draft into the store.
  // Only seed the canvas when it is still empty — never replace populated phases.
  useEffect(() => {
    if (!storeDocument) return;
    if ((storeDocument.phases?.length ?? 0) === 0) return;

    setCurrentDocument((prev) => {
      if ((prev?.phases?.length ?? 0) > 0) return prev;

      return migrateToV3({
        phases: storeDocument.phases?.map((phase) => ({ ...phase })),
        steps: storeDocument.steps?.map((step) => ({ ...step })),
        edges: storeDocument.edges,
        workflow: storeDocument.workflow,
        execution:
          storeDocument.execution as StrategyFlowDocumentV3["execution"],
        journey_description: storeDocument.journey_description,
      });
    });
  }, [storeDocument]);

  const locationState = (location.state as JourneyLocationState | null) ?? null;
  const isViewTask = locationState?.isViewTask === true;
  const targetStepId =
    typeof locationState?.step_id === "string"
      ? locationState.step_id
      : undefined;

  useEffect(() => {
    if (locationState?.openPublishDialog) {
      openPublishTemplateDialog();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focusedTaskLocation = useMemo(() => {
    if (!isViewTask || !targetStepId) {
      return undefined;
    }

    for (const phase of currentDocument.phases) {
      for (const subPhase of phase.subPhases ?? []) {
        const matchedStep = subPhase.steps?.find(
          (step) => step.id === targetStepId,
        );
        if (matchedStep) {
          return {
            phaseId: phase.id,
            subPhaseId: subPhase.id,
            stepId: matchedStep.id,
          };
        }
      }
    }

    return undefined;
  }, [currentDocument.phases, isViewTask, targetStepId]);

  const focusedPhaseId = focusedTaskLocation?.phaseId;
  const focusedSubPhaseId = focusedTaskLocation?.subPhaseId;
  const focusedStepId = focusedTaskLocation?.stepId;

  // Track expanded phases - all expanded by default
  const [expandedPhases, setExpandedPhases] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    currentDocument.phases.forEach((phase) => ids.add(phase.id));
    return ids;
  });
  const isCollapseAllExplicitRef = useRef(false);
  const knownPhaseIdsRef = useRef<Set<string>>(
    new Set(currentDocument.phases.map((phase) => phase.id)),
  );

  useEffect(() => {
    const phaseIds = currentDocument.phases.map((phase) => phase.id);
    const nextIdSet = new Set(phaseIds);
    const previouslyKnownIds = knownPhaseIdsRef.current;
    const isInitialHydration =
      previouslyKnownIds.size === 0 && phaseIds.length > 0;
    const isFullIdReplacement =
      previouslyKnownIds.size > 0 &&
      phaseIds.length > 0 &&
      phaseIds.every((phaseId) => !previouslyKnownIds.has(phaseId));
    const newlyAddedPhaseIds = phaseIds.filter(
      (phaseId) => !previouslyKnownIds.has(phaseId),
    );

    setExpandedPhases((previous) => {
      // Keep explicit "collapse all" intact across document refreshes.
      if (previous.size === 0 && isCollapseAllExplicitRef.current) {
        return previous;
      }

      const retained = new Set<string>();
      previous.forEach((phaseId) => {
        if (nextIdSet.has(phaseId)) {
          retained.add(phaseId);
        }
      });

      // If IDs were replaced entirely (common during streamed draft refresh),
      // expand all current phases so the canvas does not appear empty.
      if (
        retained.size === 0 &&
        phaseIds.length > 0 &&
        (isInitialHydration || isFullIdReplacement)
      ) {
        return new Set(phaseIds);
      }

      if (newlyAddedPhaseIds.length === 0) {
        return retained.size === previous.size ? previous : retained;
      }

      const nextExpanded = new Set(retained);
      newlyAddedPhaseIds.forEach((phaseId) => {
        nextExpanded.add(phaseId);
      });

      return nextExpanded;
    });

    knownPhaseIdsRef.current = nextIdSet;
  }, [currentDocument.phases]);

  // Description expand/collapse state
  const [showFullDescription, setShowFullDescription] = useState(false);

  // View options state
  const [isViewOptionsOpen, setIsViewOptionsOpen] = useState(false);
  const [workflowView, setWorkflowView] = useState<WorkflowView>("focus");
  const [dependencyView, setDependencyView] =
    useState<DependencyView>("section");
  const viewOptionsButtonRef = useRef<HTMLButtonElement>(null);

  // Active tab state
  const [activeTab, setActiveTab] = useState<"journey" | "deliverables" | "diff">(
    () => (isCollabChat ? "deliverables" : "journey"),
  );
  const [isJourneyModeView, setIsJourneyModeView] = useState(false);
  const [showDeliverablesTooltip, setShowDeliverablesTooltip] = useState(false);
  const [showJourneyDisabledTooltip, setShowJourneyDisabledTooltip] =
    useState(false);
  const [flowFitViewRequest, setFlowFitViewRequest] = useState(0);
  const [sectionFitViewRequest, setSectionFitViewRequest] = useState(0);
  const [isFlowCollapsedAll, setIsFlowCollapsedAll] = useState(false);
  const [isPanModeActive, setIsPanModeActive] = useState(false);

  useEffect(() => {
    if (!isCollabChat) return;
    if (activeTab !== "deliverables") {
      setActiveTab("deliverables");
    }
    if (isJourneyModeView) {
      setIsJourneyModeView(false);
    }
  }, [isCollabChat, activeTab, isJourneyModeView]);

  // Zoom state
  const [zoomLevel, setZoomLevel] = useState(100);
  const MIN_ZOOM = 25;
  const MAX_ZOOM = 200;
  const ZOOM_STEP = 10;

  const handleZoomIn = useCallback(() => {
    setZoomLevel((prev) => Math.min(prev + ZOOM_STEP, MAX_ZOOM));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomLevel((prev) => Math.max(prev - ZOOM_STEP, MIN_ZOOM));
  }, []);

  const handleFitView = useCallback(() => {
    if (isJourneyModeView) {
      setFlowFitViewRequest((prev) => prev + 1);
      return;
    }

    setZoomLevel(100);
    setSectionFitViewRequest((prev) => prev + 1);
  }, [isJourneyModeView]);

  const selectedStepNumberById = useMemo(() => {
    const map = new Map<string, string>();

    const getStepNumber = (
      entry: Record<string, unknown>,
    ): string | undefined => {
      const explicitStepId = entry.step_id;
      if (
        typeof explicitStepId === "string" &&
        explicitStepId.trim().length > 0
      ) {
        return explicitStepId.trim();
      }

      const stepNo = entry["Step No."];
      if (typeof stepNo === "string" && stepNo.trim().length > 0) {
        return stepNo.trim();
      }

      const stepNumber = entry.stepNumber;
      if (typeof stepNumber === "number" && Number.isFinite(stepNumber)) {
        return `Step: ${stepNumber}`;
      }

      return undefined;
    };

    (currentDocument.phases ?? []).forEach((phase) => {
      (phase.subPhases ?? []).forEach((subPhase) => {
        (subPhase.steps ?? []).forEach((step) => {
          const stepRecord = step as unknown as Record<string, unknown>;
          const mappedStepNumber = getStepNumber(stepRecord);
          if (mappedStepNumber) {
            map.set(step.id, mappedStepNumber);
          }

          (step.subSteps ?? []).forEach((subStep) => {
            const subStepRecord = subStep as unknown as Record<string, unknown>;
            const mappedSubStepNumber = getStepNumber(subStepRecord);
            if (mappedSubStepNumber) {
              map.set(subStep.id, mappedSubStepNumber);
            }
          });
        });
      });
    });

    return map;
  }, [currentDocument.phases]);

  // True when journeyStatus prop indicates plan was approved (including post-approval execution states)
  const _POST_APPROVAL_STATUSES = new Set([
    "approved",
    "execution_started",
    "execution_completed",
    "execution_failed",
    "partially_executed",
  ]);
  const isStaticallyApproved =
    typeof journeyStatus === "string" &&
    _POST_APPROVAL_STATUSES.has(journeyStatus.trim().toLowerCase());

  const normalizedJourneyStatus =
    typeof journeyStatus === "string" ? journeyStatus.trim() : "";

  // Journey statuses that allow `/v1/journeys/execute/step` to fire on a
  // hydrated (re-opened) journey. Mirrors backend `JourneyStatus`:
  //   APPROVED            — plan approved, never executed → run all pending
  //   execution_started   — interrupted run → resume pending
  //   execution_completed — end state, Run is allowed as a Re-run that
  //                         re-executes every step.
  //   execution_failed    — end state, same Re-run semantics; lets the
  //                         user retry the whole flow.
  // Excluded by design:
  //   DRAFT/PUBLISHED/ARCHIVED — pre-approval, nothing to execute
  // The actual "Re-Run" label and rerun-mode guards inside
  // `executeStepsById` are derived from per-step terminal status (see
  // `isRerunMode` defined further down), not from the journey-level
  // status — so a partially-failed journey (e.g. 4/5 completed + 1
  // failed) is also treated as Re-Run even if the backend hasn't yet
  // rolled the journey-level status up.
  const HYDRATION_RUNNABLE_STATUSES = [
    "APPROVED",
    "execution_started",
    "execution_paused",
    "execution_completed",
    "execution_failed",
  ];

  // Hydration gate: case-aware match against the backend enum, plus a
  // defensive lowercase fallback for "approved" (legacy data may still flow
  // through with that casing).
  const isStaticallyRunnable =
    HYDRATION_RUNNABLE_STATUSES.includes(normalizedJourneyStatus) ||
    normalizedJourneyStatus.toLowerCase() === "approved";

  // Approval-equivalent flag — kept for the legacy toast wording inside
  // executeStepsById and any downstream component that still reads this.
  const isJourneyApproved = isStaticallyApproved || isPlanApprovedInSession;

  // Runnable = either hydrated into a runnable status OR the live planning
  // stream just emitted `Plan Approved`. Encodes both scenarios the user
  // asked for (hydrated journey + runtime stream) in a single predicate.
  const isJourneyRunnable = isStaticallyRunnable || isPlanApprovedInSession;

  // Stream-response gate: only meaningful while a live planning stream is
  // in flight. Skip the check entirely when the journey is hydrated into
  // any runnable status (APPROVED / execution_started) — for those, the
  // planning stream already finished in a prior session and no fresh
  // stream events will arrive on reopen. Live sessions still rely on
  // hasReceivedSystemStreamResponse (flipped by the system-event listener).
  const isStreamCheckPassed =
    isStaticallyRunnable || hasReceivedSystemStreamResponse;

  // Run-button policy:
  //   • Disabled in collab/read-only mode.
  //   • Disabled while a run is mid-flight (prevents double-fire).
  //   • Disabled when the journey isn't in a runnable state. Runnable =
  //     hydrated into APPROVED / execution_started / execution_completed
  //     / execution_failed, or live Plan Approved arrived. Completed and
  //     Failed unlock Re-run; the rerun-mode branch in `executeStepsById`
  //     skips the completed-filter so the whole journey re-executes.
  //   • Disabled when session/journey context isn't ready.
  const isRunButtonEnabled =
    !isExecutingRun && isJourneyRunnable && !!chatSessionId && !!journeyId;

  //      mid-run reports `execution_started` via the journeyStatus prop or
  //      journeyTiming.status (GET /v1/journeys/{id}). Terminal statuses
  //      (execution_completed/failed) leave controls enabled.
  const normalizedTimingStatus =
    typeof journeyTiming?.status === "string"
      ? journeyTiming.status.trim()
      : "";
  const isJourneyInExecutionMode =
    liveExecutionState === "running"
      ? true
      : liveExecutionState === "done"
        ? false
        : isExecutingRun ||
          normalizedJourneyStatus === "execution_started" ||
          normalizedJourneyStatus === "execution_paused" ||
          normalizedTimingStatus === "execution_started" ||
          normalizedTimingStatus === "execution_paused";
  const isShareDisabled =
    isShareDisabledByStream || isJourneyInExecutionMode || isDraftPutInFlight;

  const executeStepsById = useCallback(
    async (stepIds: string[]) => {
      // Already running: silent no-op — the button is disabled during an
      // active run, so this branch only triggers for keyboard fast-clicks.
      if (isExecutingRun) {
        return;
      }

      const allExecutableStepIds = Array.from(selectedStepNumberById.keys());
      if (allExecutableStepIds.length === 0) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message: "No executable steps were found for this journey.",
          variant: "error",
        });
        return;
      }

      const liveStatusRecord =
        useStepProgressStore.getState().liveStatusByStepId;
      const hasStepCompleted = (stepId: string) =>
        liveStatusRecord[stepId] === "completed";
      const hasStepFailed = (stepId: string) =>
        liveStatusRecord[stepId] === "failed";
      const hasStepReachedTerminal = (stepId: string) =>
        hasStepCompleted(stepId) || hasStepFailed(stepId);

      const hasManualSelection = stepIds.length > 0;

      // Re-run mode (snapshot at click time): every executable step has
      // reached a terminal status (completed or failed). This subsumes the
      // journey-level statuses `execution_completed` and `execution_failed`
      // and also catches the in-between case the user described — e.g.
      // 4/5 completed + 1 failed — even when the backend hasn't yet
      // rolled the journey-level status up. When in re-run mode:
      //   • the journey-state gate below is bypassed (so a `partially_
      //     executed` or status-lagging journey still re-runs),
      //   • the "all steps already executed" guard is suppressed (the user
      //     is intentionally re-executing them), and
      //   • the completed-filter is skipped, so completed/failed steps are
      //     included in the request body alongside any manually-selected
      //     subset.
      const isRerunModeAtClick =
        allExecutableStepIds.length > 0 &&
        allExecutableStepIds.every(hasStepReachedTerminal);

      // Journey-state gate: only allowed when the journey is in a runnable
      // state — APPROVED / execution_started / execution_completed /
      // execution_failed on hydration, or live Plan Approved received —
      // OR we're in step-level re-run mode (every step already terminal).
      // Anything else (DRAFT / PUBLISHED / ARCHIVED) is pre-approval, with
      // nothing to execute.
      if (!isJourneyRunnable && !isRerunModeAtClick) {
        const message = !isJourneyApproved
          ? "Run is enabled only after journey approval."
          : "Run is unavailable for this journey state.";
        onShowNotificationToast?.({
          title: "Run unavailable",
          message,
          variant: "error",
        });
        return;
      }

      // Stream-check is meaningful only while a planning stream is in
      // flight. In re-run mode the planning stream is long since done, so
      // skip the check (otherwise a status-lagging journey would always
      // toast "Journey is still initializing.").
      if (!isStreamCheckPassed && !isRerunModeAtClick) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message:
            "Journey is still initializing. Please wait for the planning stream to finish before running.",
          variant: "error",
        });
        return;
      }

      const isAllStepsAlreadyExecuted =
        allExecutableStepIds.every(hasStepCompleted);
      if (
        !hasManualSelection &&
        isAllStepsAlreadyExecuted &&
        !isRerunModeAtClick
      ) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message: "All steps are already executed.",
          variant: "error",
        });
        return;
      }

      const candidateStepIds = hasManualSelection
        ? stepIds
        : allExecutableStepIds;

      // Manual selection → run exactly what the user picked.
      // Re-run mode (no selection) → run every executable step including
      //   already-completed and failed ones, so the journey re-runs
      //   end-to-end.
      // Otherwise → run only the not-yet-completed steps (resume semantics).
      const executableStepIds =
        hasManualSelection || isRerunModeAtClick
          ? candidateStepIds
          : candidateStepIds.filter((stepId) => !hasStepCompleted(stepId));

      const stepsToExecute = Array.from(
        new Set(
          executableStepIds
            .map((stepId) => selectedStepNumberById.get(stepId))
            .filter(
              (stepNumber): stepNumber is string =>
                typeof stepNumber === "string" && stepNumber.trim().length > 0,
            ),
        ),
      );

      // No selected/all steps resolved to executable step numbers.
      if (stepsToExecute.length === 0) {
        onShowNotificationToast?.({
          title: hasManualSelection ? "Nothing to run" : "Already executed",
          message: hasManualSelection
            ? "No executable selected step(s) were found."
            : "All steps are already executed.",
          variant: "error",
        });
        return;
      }

      if (!chatSessionId || !journeyId) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message:
            "Missing session context. Please refresh and open the journey again.",
          variant: "error",
        });
        return;
      }

      try {
        setIsExecutingRun(true);

        // Enable the Deliverables tab the moment Run is clicked. Canvas.tsx
        // listens for `llm-system-event` and flips `journeyRunStarted` to
        // `true` whenever it sees `event === "journey_run_started"`, which
        // ungates the Deliverables tab and lets `FullScreenMarkdownPreview`
        // start streaming visualizations as steps emit content. The backend
        // /v1/journeys/execute/step stream emits `Step: N_started` per
        // step but no synthetic top-level `journey_run_started`, so we
        // dispatch one here so the tab unlocks immediately rather than only
        // after the first step finishes (or never, if execution stalls).
        window.dispatchEvent(
          new CustomEvent("llm-system-event", {
            detail: {
              event: "journey_run_started",
              chatSessionId: chatSessionId ?? undefined,
            },
          }),
        );

        // const token = getAccessToken();
        // if (!token) {
        //   throw new Error("Missing access token");
        // }
        const response = await authFetch(
          `${API_BASE_URL}/v1/journeys/execute/step`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              // Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              chat_id: chatSessionId,
              journey_id: journeyId,
              steps: stepsToExecute,
              model: resolveChatModelForSession(chatSessionId),
            }),
          },
        );

        if (!response.ok) {
          const apiError = await buildApiError(response);
          const apiMessage = apiError.message;

          if (response.status === 422) {
            onShowNotificationToast?.({
              title: "Run failed",
              message:
                apiMessage ??
                "Unable to run selected steps due to validation errors.",
              variant: "error",
            });
            return;
          }

          throw new Error(
            apiMessage ??
              `Execute step request failed with status ${response.status}`,
          );
        }

        const { errorMessage: executeStepsErrorMessage, journeyCompleted } =
          await consumeExecuteStepsSse(
            response,
            (payload) => {
              const mcpContent =
                payload.type === "hitl-mcp-ui" && payload.content
                  ? String(payload.content)
                  : null;
              const pending = {
                request_id: String(payload.request_id ?? ""),
                message: String(
                  payload.message ?? "An action is required to continue.",
                ),
                options: Array.isArray(payload.options)
                  ? (payload.options as string[])
                  : ["retry", "skip", "abort"],
                input_type: String(payload.input_type ?? ""),
                scenario: String(payload.scenario ?? ""),
                step_id:
                  payload.step_id != null ? String(payload.step_id) : null,
                step_name:
                  payload.stepName != null ? String(payload.stepName) : null,
                tool_name:
                  payload.tool_name != null ? String(payload.tool_name) : null,
                workflow_id:
                  payload.workflow_id != null
                    ? String(payload.workflow_id)
                    : null,
                mcpContent,
              };
              setPendingHitl(pending);

              // If the BFF provided a MCP UI payload, inject it into the chat
              // as an MCP_UI message
              if (mcpContent) {
                window.dispatchEvent(
                  new CustomEvent("hitl-mcp-message", {
                    detail: { content: mcpContent },
                  }),
                );
              }
            },
            null,
            chatSessionId,
          );

        if (journeyCompleted) {
          setJourneyInterrupted(false);
        } else if (!executeStepsErrorMessage) {
          // Stream ended without completion event and without an explicit error —
          // the connection was likely dropped.
          setJourneyInterrupted(true);
        }

        if (executeStepsErrorMessage) {
          onShowNotificationToast?.({
            title: "Run failed",
            message: executeStepsErrorMessage,
            variant: "error",
          });
        }
      } catch (error) {
        console.error(
          "[HierarchicalJourneyFlowView] Failed to execute selected steps",
          error,
        );
        setJourneyInterrupted(true);
        onShowNotificationToast?.({
          title: "Run failed",
          message:
            error instanceof Error && error.message
              ? error.message
              : "Unable to run selected steps. Please try again.",
          variant: "error",
        });
      } finally {
        setIsExecutingRun(false);
        setIsExecutionPaused(false);
        setIsPausePending(false);
        setIsResumePending(false);
      }
    },
    [
      chatSessionId,
      isStreamCheckPassed,
      isExecutingRun,
      isJourneyApproved,
      isJourneyRunnable,
      journeyId,
      journeyStatus,
      normalizedJourneyStatus,
      isPlanApprovedInSession,
      onShowNotificationToast,
      selectedStepNumberById,
      setJourneyInterrupted,
      setPendingHitl,
    ],
  );

  const handleHitlDecision = useCallback(
    async (decision: string) => {
      if (!pendingHitl) return;
      try {
        await postHitlResponse({
          request_id: pendingHitl.request_id,
          workflow_id: pendingHitl.workflow_id ?? undefined,
          step_id: pendingHitl.step_id ?? undefined,
          tool_name: pendingHitl.tool_name ?? undefined,
          scenario: pendingHitl.scenario || undefined,
          decision,
          usecase: "ams",
        });
      } catch (err) {
        console.error(
          "[HierarchicalJourneyFlowView] HITL response failed",
          err,
        );
        onShowNotificationToast?.({
          title: "Action failed",
          message:
            err instanceof Error
              ? err.message
              : "Failed to send your decision.",
          variant: "error",
        });
      } finally {
        setPendingHitl(null);
      }
    },
    [onShowNotificationToast, pendingHitl, setPendingHitl],
  );

  const handlePauseExecution = useCallback(async () => {
    if (!journeyId || !isExecutingRun || isExecutionPaused || isPausePending)
      return;
    setIsPausePending(true);
    try {
      await postHitlResponse({
        workflow_id: journeyId,
        signal: "pause",
      });
    } catch (err) {
      // Signal failed — roll back pending state so the button is usable again.
      setIsPausePending(false);
      console.error("[HierarchicalJourneyFlowView] Pause signal failed", err);
      onShowNotificationToast?.({
        title: "Pause failed",
        message:
          err instanceof Error ? err.message : "Failed to send pause signal.",
        variant: "error",
      });
    }
  }, [
    journeyId,
    isExecutingRun,
    isExecutionPaused,
    isPausePending,
    onShowNotificationToast,
  ]);

  const handleResumeExecution = useCallback(async () => {
    if (!journeyId || !isExecutionPaused || isResumePending) return;
    setIsResumePending(true);
    try {
      await postHitlResponse({
        workflow_id: journeyId,
        signal: "resume",
      });
    } catch (err) {
      // Signal failed — roll back pending state so the button is usable again.
      setIsResumePending(false);
      console.error("[HierarchicalJourneyFlowView] Resume signal failed", err);
      onShowNotificationToast?.({
        title: "Resume failed",
        message:
          err instanceof Error ? err.message : "Failed to send resume signal.",
        variant: "error",
      });
    }
  }, [journeyId, isExecutionPaused, isResumePending, onShowNotificationToast]);

  const handleRunSelectedSteps = useCallback(async () => {
    if (isJourneyReadOnly) return;
    // Skip only when a run is already mid-flight (the button is also
    // disabled in that case, this is just a defensive double-click guard).
    // Every other failure mode — missing session/journey, not yet approved,
    // all steps already executed, etc. — is handled (and toasted) inside
    // executeStepsById so the user always gets feedback for the click.
    if (isExecutingRun) return;
    await executeStepsById(selectedGroupedStepIds);
  }, [
    executeStepsById,
    isExecutingRun,
    isJourneyReadOnly,
    selectedGroupedStepIds,
  ]);

  const handleRunSingleStep = useCallback(
    async (step: StrategyFlowStep) => {
      if (isJourneyReadOnly) {
        return;
      }

      if (!isJourneyApproved) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message: "Run is enabled only after journey approval.",
          variant: "error",
        });
        return;
      }

      if (isExecutingRun || !isStreamCheckPassed) {
        return;
      }

      const stepNumber = selectedStepNumberById.get(step.id);
      if (!stepNumber) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message: "Step number not found for this step.",
          variant: "error",
        });
        return;
      }

      const liveStatusRecord =
        useStepProgressStore.getState().liveStatusByStepId;
      if (liveStatusRecord[step.id] === "completed") {
        onShowNotificationToast?.({
          title: "Already executed",
          message: "This step has already been executed.",
          variant: "error",
        });
        return;
      }

      if (!chatSessionId || !journeyId) {
        onShowNotificationToast?.({
          title: "Run unavailable",
          message:
            "Missing session context. Please refresh and open the journey again.",
          variant: "error",
        });
        return;
      }

      try {
        setIsExecutingRun(true);
        const response = await authFetch(
          `${API_BASE_URL}/v1/journeys/execute/step`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              chat_id: chatSessionId,
              isJourneyReadOnly,
              journey_id: journeyId,
              steps: [stepNumber],
              model: resolveChatModelForSession(chatSessionId),
            }),
          },
        );

        if (!response.ok) {
          const apiError = await buildApiError(response);
          const apiMessage = apiError.message;

          if (response.status === 422) {
            onShowNotificationToast?.({
              title: "Run failed",
              message:
                apiMessage ?? "Unable to run step due to validation errors.",
              variant: "error",
            });
            return;
          }

          throw new Error(
            apiMessage ??
              `Execute step request failed with status ${response.status}`,
          );
        }

        const { errorMessage: executeStepsErrorMessage, journeyCompleted } =
          await consumeExecuteStepsSse(
            response,
            (payload) => {
              const mcpContent =
                payload.type === "hitl-mcp-ui" && payload.content
                  ? String(payload.content)
                  : null;
              const pending = {
                request_id: String(payload.request_id ?? ""),
                message: String(
                  payload.message ?? "An action is required to continue.",
                ),
                options: Array.isArray(payload.options)
                  ? (payload.options as string[])
                  : ["retry", "skip", "abort"],
                input_type: String(payload.input_type ?? ""),
                scenario: String(payload.scenario ?? ""),
                step_id:
                  payload.step_id != null ? String(payload.step_id) : null,
                step_name:
                  payload.stepName != null ? String(payload.stepName) : null,
                tool_name:
                  payload.tool_name != null ? String(payload.tool_name) : null,
                workflow_id:
                  payload.workflow_id != null
                    ? String(payload.workflow_id)
                    : null,
                mcpContent,
              };
              setPendingHitl(pending);

              if (mcpContent) {
                window.dispatchEvent(
                  new CustomEvent("hitl-mcp-message", {
                    detail: { content: mcpContent },
                  }),
                );
              }
            },
            draftStreamHandlers,
            chatSessionId,
          );

        if (journeyCompleted) {
          setJourneyInterrupted(false);
        } else if (!executeStepsErrorMessage) {
          setJourneyInterrupted(true);
        }

        if (executeStepsErrorMessage) {
          onShowNotificationToast?.({
            title: "Run failed",
            message: executeStepsErrorMessage,
            variant: "error",
          });
        }
      } catch (error) {
        console.error(
          "[HierarchicalJourneyFlowView] Failed to execute step",
          error,
        );
        onShowNotificationToast?.({
          title: "Run failed",
          message:
            error instanceof Error && error.message
              ? error.message
              : "Unable to run step. Please try again.",
          variant: "error",
        });
      } finally {
        setIsExecutingRun(false);
        setIsExecutionPaused(false);
        setIsPausePending(false);
        setIsResumePending(false);
      }
    },
    [
      chatSessionId,
      isStreamCheckPassed,
      isExecutingRun,
      isJourneyApproved,
      journeyId,
      onShowNotificationToast,
      draftStreamHandlers,
      selectedStepNumberById,
      setJourneyInterrupted,
      setPendingHitl,
    ],
  );

  const togglePhaseExpand = useCallback((phaseId: string) => {
    setExpandedPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) {
        next.delete(phaseId);
      } else {
        next.add(phaseId);
      }
      isCollapseAllExplicitRef.current = false;
      return next;
    });
  }, []);

  // Listen for resume requests dispatched by PreviewMarkdown after backfill completes
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ step_ids: string[] }>).detail;
      if (!detail?.step_ids?.length) return;
      void executeStepsById(detail.step_ids);
    };
    window.addEventListener("journey-resume-requested", handler);
    return () =>
      window.removeEventListener("journey-resume-requested", handler);
  }, [executeStepsById]);

  const isSectionAllCollapsed = expandedPhases.size === 0;
  const isAllCollapsed = isJourneyModeView
    ? isFlowCollapsedAll
    : isSectionAllCollapsed;

  const handleToggleAll = useCallback(() => {
    if (isJourneyModeView) {
      setIsFlowCollapsedAll((prev) => !prev);
      return;
    }

    setExpandedPhases((prev) => {
      if (prev.size === 0) {
        isCollapseAllExplicitRef.current = false;
        return new Set(currentDocument.phases.map((phase) => phase.id));
      }
      isCollapseAllExplicitRef.current = true;
      return new Set<string>();
    });
  }, [currentDocument.phases, isJourneyModeView]);

  const _totalActivities = useMemo(() => {
    return currentDocument.phases.reduce(
      (total, phase) => total + countActivities(phase),
      0,
    );
  }, [currentDocument.phases]);

  const totalAgents = useMemo(() => {
    const agentNames = new Set<string>();
    currentDocument.phases.forEach((phase) => {
      phase.subPhases?.forEach((subPhase) => {
        subPhase.steps?.forEach((step) => {
          if (step.agent?.name) {
            agentNames.add(step.agent.name);
          }
        });
      });
    });
    return agentNames.size;
  }, [currentDocument.phases]);

  // Bump sectionStreamRemountTick on every `journey-execute-stream-end` so the
  // Section view remounts when journey execution streams finish.
  useEffect(() => {
    const handleStreamEnd = () => {
      setSectionStreamRemountTick((tick) => tick + 1);
    };
    window.addEventListener("journey-execute-stream-end", handleStreamEnd);
    return () => {
      window.removeEventListener("journey-execute-stream-end", handleStreamEnd);
    };
  }, []);

  const sectionViewRefreshKey = useMemo(() => {
    const phaseSignature = (currentDocument.phases ?? [])
      .map((phase) => {
        const subPhaseSignature = (phase.subPhases ?? [])
          .map((subPhase) => `${subPhase.id}:${subPhase.steps?.length ?? 0}`)
          .join(",");
        return `${phase.id}[${subPhaseSignature}]`;
      })
      .join("|");

    return `${currentDocument.phases?.length ?? 0}:${phaseSignature}#${sectionStreamRemountTick}`;
  }, [currentDocument.phases, sectionStreamRemountTick]);

  useEffect(() => {
    if (activeTab !== "journey" || isJourneyModeView) {
      return;
    }
    setSectionFitViewRequest((previous) => previous + 1);
  }, [activeTab, isJourneyModeView]);

  // Keep dropdown dependency selection in sync with the actual rendered view
  useEffect(() => {
    if (activeTab !== "journey" || !isJourneyModeView) {
      setDependencyView("section");
      return;
    }
    setDependencyView("flow");
  }, [activeTab, isJourneyModeView]);

  useEffect(() => {
    if (
      !isViewTask ||
      !focusedPhaseId ||
      activeTab !== "journey" ||
      isJourneyModeView
    ) {
      return;
    }

    const focusedPhaseCard = phaseCardRefs.current[focusedPhaseId];
    if (!focusedPhaseCard) {
      return;
    }

    const animationFrameId = window.requestAnimationFrame(() => {
      focusedPhaseCard.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "nearest",
      });
    });

    return () => window.cancelAnimationFrame(animationFrameId);
  }, [activeTab, focusedPhaseId, isJourneyModeView, isViewTask]);

  // Subscribe to live execution status from step progress store
  const {
    completedSteps,
    failedSteps,
    currentStartedStepKey,
    stepUuidByStepKey,
  } = useStepProgress();

  // Build a map from step ID → live execution status
  const liveStatusByStepId = useMemo(() => {
    const completedSet = new Set(completedSteps);
    const failedSet = new Set(failedSteps);
    const statusMap = new Map<string, string>();
    const statusByUuid = new Map<string, "completed" | "failed" | "active">();

    const statusWeight: Record<"completed" | "active" | "failed", number> = {
      completed: 1,
      active: 2,
      failed: 3,
    };

    const setStatusByUuid = (
      stepKey: string,
      status: "completed" | "failed" | "active",
    ) => {
      const stepUuid = stepUuidByStepKey[stepKey];
      if (!stepUuid) return;
      const existingStatus = statusByUuid.get(stepUuid);
      if (
        !existingStatus ||
        statusWeight[status] > statusWeight[existingStatus]
      ) {
        statusByUuid.set(stepUuid, status);
      }
    };

    completedSet.forEach((stepKey) => setStatusByUuid(stepKey, "completed"));
    failedSet.forEach((stepKey) => setStatusByUuid(stepKey, "failed"));
    if (currentStartedStepKey) {
      setStatusByUuid(currentStartedStepKey, "active");
    }

    const sortedPhases = [...currentDocument.phases].sort(
      (a, b) =>
        (a.layout?.columnIndex ?? a.order ?? 0) -
        (b.layout?.columnIndex ?? b.order ?? 0),
    );
    let globalStepIndex = 0;

    for (const phase of sortedPhases) {
      const sortedSubPhases = [...(phase.subPhases ?? [])].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0),
      );
      for (const subPhase of sortedSubPhases) {
        for (const step of (subPhase.steps ?? [])
          .slice()
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
          globalStepIndex++;
          const stepKey = `step-${globalStepIndex}`;
          const subSteps = step.subSteps ?? [];
          const isContainer =
            step.stepType === "container" && subSteps.length > 0;
          // Match by step.id == event step_uuid (primary) then fall back to step-N key
          const stepStatusFromUuid = step.id
            ? statusByUuid.get(step.id)
            : undefined;

          if (!isContainer) {
            if (stepStatusFromUuid) {
              statusMap.set(step.id, stepStatusFromUuid);
            } else if (failedSet.has(stepKey)) {
              statusMap.set(step.id, "failed");
            } else if (currentStartedStepKey === stepKey) {
              statusMap.set(step.id, "active");
            } else if (completedSet.has(stepKey)) {
              statusMap.set(step.id, "completed");
            }
          }

          if (isContainer) {
            for (const subStep of subSteps) {
              globalStepIndex++;
              const childKey = `step-${globalStepIndex}`;
              // Match by subStep.id == event step_uuid (primary) then fall back to step-N key
              const childStatusFromUuid = subStep.id
                ? statusByUuid.get(subStep.id)
                : undefined;
              if (childStatusFromUuid) {
                statusMap.set(subStep.id, childStatusFromUuid);
              } else if (failedSet.has(childKey)) {
                statusMap.set(subStep.id, "failed");
              } else if (currentStartedStepKey === childKey) {
                statusMap.set(subStep.id, "active");
              } else if (completedSet.has(childKey)) {
                statusMap.set(subStep.id, "completed");
              }
            }
          }
        }
      }
    }

    return statusMap;
  }, [
    currentDocument.phases,
    completedSteps,
    failedSteps,
    currentStartedStepKey,
    stepUuidByStepKey,
  ]);

  // Sync the computed liveStatusByStepId into the progress store so that
  // step config panels (StepConfigPanel / StepsList) can check lock state.
  useEffect(() => {
    const record: Record<string, string> = {};
    liveStatusByStepId.forEach((status, id) => {
      record[id] = status;
    });
    useStepProgressStore.getState().setLiveStatusByStepId(record);
  }, [liveStatusByStepId]);

  // Determine if ALL steps in the journey have completed execution
  const isAllStepsCompleted = useMemo(() => {
    const stepIds: string[] = [];
    (currentDocument.phases ?? []).forEach((phase) => {
      (phase.subPhases ?? []).forEach((subPhase) => {
        (subPhase.steps ?? []).forEach((step) => {
          const subSteps = step.subSteps ?? [];
          if (step.stepType === "container" && subSteps.length > 0) {
            subSteps.forEach((ss) => stepIds.push(ss.id));
          } else {
            stepIds.push(step.id);
          }
        });
      });
    });
    if (stepIds.length === 0) return false;
    return stepIds.every((id) => liveStatusByStepId.get(id) === "completed");
  }, [currentDocument.phases, liveStatusByStepId]);

  // Drives the Run-button label: "Re-Run" iff every executable step is
  // in a terminal state (completed OR failed). This is intentionally
  // step-level — the journey-level status (`execution_completed` /
  // `execution_failed`) is just one signal; we also want "Re-Run" for
  // partially-failed end states like 4 completed + 1 failed where the
  // backend's journey-level rollup may lag or be ambiguous. Mirrors the
  // rerun-mode check inside `executeStepsById` (which uses a snapshot of
  // the same map at click time).
  const isRerunMode = useMemo(() => {
    if (selectedStepNumberById.size === 0) return false;
    let everyTerminal = true;
    selectedStepNumberById.forEach((_value, stepId) => {
      if (!everyTerminal) return;
      const status = liveStatusByStepId.get(stepId);
      if (status !== "completed" && status !== "failed") {
        everyTerminal = false;
      }
    });
    return everyTerminal;
  }, [selectedStepNumberById, liveStatusByStepId]);

  // Effective enable predicate for the Run/Re-Run button. Merges:
  //   1. `isRunButtonEnabled` — the journey-status-based gate (covers
  //      APPROVED / execution_started / execution_completed / execution_
  //      failed and the live `Plan Approved` flag).
  //   2. `isRerunMode` — the step-level rerun signal. We OR this in so a
  //      journey whose status hasn't been rolled up to a runnable value
  //      (e.g. `partially_executed`, or any backend lag right after the
  //      last `Step: N_completed` SSE event) STILL keeps the button
  //      clickable as long as every step is in a terminal state. Without
  //      this, the label flips to "Re-Run" but the button stays grayed.
  // Other guardrails — collab/read-only, mid-flight runs, missing
  // session/journey context — are preserved.
  const isRunOrRerunEnabled =
    isRunButtonEnabled ||
    (isRerunMode && !isExecutingRun && !!chatSessionId && !!journeyId);

  const handleDeleteStep = useCallback(
    async (
      step: StrategyFlowStep,
      _subPhase: StrategyFlowSubPhase,
      _phase: StrategyFlowPhase,
    ) => {
      if (isJourneyReadOnly) {
        return;
      }

      if (!journeyId) {
        console.warn(
          "[HierarchicalJourneyFlowView] Missing journeyId for delete draft update",
        );
        return;
      }

      const previousDoc = currentDocument;

      try {
        // Delete the activity from the document currently rendered on the
        // canvas. The strategy-flow store can still hold an older template
        // snapshot after a rejection/re-submit, which means it may not
        // contain the clicked activity and `removeStep` fails before the PUT.
        // `buildDraftAfterStepDelete` also mirrors nested steps into its flat
        // index, so this includes activities authored in the displayed flow.
        const flatDraft = {
          phases:
            currentDocument.phases as unknown as StrategyFlowDocument["phases"],
          steps:
            currentDocument.steps as unknown as StrategyFlowDocument["steps"],
          edges: currentDocument.edges ?? [],
          workflow: currentDocument.workflow ?? { id: "", title: "" },
          execution: currentDocument.execution,
          journey_description: currentDocument.journey_description,
        } as StrategyFlowDocument;
        const nextDraft = buildDraftAfterStepDelete(flatDraft, step.id);
        const nextDoc = migrateToV3({
          phases: nextDraft.phases?.map((draftPhase) => ({ ...draftPhase })),
          steps: nextDraft.steps?.map((draftStep) => ({ ...draftStep })),
          edges: nextDraft.edges,
          workflow: nextDraft.workflow,
          execution: nextDraft.execution as StrategyFlowDocumentV3["execution"],
          journey_description: nextDraft.journey_description,
        });
        setCurrentDocument(nextDoc);

        beginDraftPutTracking();
        await updateJourneyDraft(
          journeyId,
          nextDraft as unknown as Record<string, unknown>,
          undefined,
          draftStreamHandlers ?? undefined,
        );
        onDraftUpdated?.();
        void refreshRepublishEligibility();
      } catch (err) {
        setCurrentDocument(previousDoc);
        console.warn(
          "[HierarchicalJourneyFlowView] Failed to save journey draft after delete:",
          err,
        );
      } finally {
        endDraftPutTracking();
      }
    },
    [
      beginDraftPutTracking,
      journeyId,
      isJourneyReadOnly,
      currentDocument,
      endDraftPutTracking,
      updateJourneyDraft,
      draftStreamHandlers,
      onDraftUpdated,
      refreshRepublishEligibility,
    ],
  );

  const handleAddStep = useCallback(
    async (
      subPhase: StrategyFlowSubPhase,
      phase: StrategyFlowPhase,
      anchorStep: StrategyFlowStep,
      title: string,
      description: string,
    ) => {
      if (isJourneyReadOnly) {
        return;
      }

      if (!journeyId) {
        console.warn(
          "[HierarchicalJourneyFlowView] Missing journeyId for add-step draft update",
        );
        return;
      }

      const previousDoc = currentDocument;

      try {
        // Always derive flatDraft from currentDocument (the optimistic display state)
        // rather than storeDocument. After a PUT, useUpdateJourneyDraft refetches the
        // draft and overwrites storeDocument with backend data. The backend can return
        // phases where newly-added steps are absent (only in the flat steps array),
        // so using storeDocument as the anchor-lookup base causes the next insertion
        // to fall back to "append at end" instead of the requested position.
        const flatStepsFromCurrentDoc = (currentDocument.phases ?? []).flatMap(
          (p) =>
            (
              (p as unknown as { subPhases?: StrategyFlowSubPhase[] })
                .subPhases ?? []
            ).flatMap((sp) =>
              (sp.steps ?? []).map((s) => ({
                ...s,
                phaseId: p.id,
                subPhaseId: sp.id,
              })),
            ),
        );
        const flatDraft = {
          phases:
            currentDocument.phases as unknown as StrategyFlowDocument["phases"],
          steps: flatStepsFromCurrentDoc,
          edges: currentDocument.edges ?? [],
          workflow: currentDocument.workflow ?? { id: "", title: "" },
          execution: currentDocument.execution,
          journey_description: currentDocument.journey_description,
        } as unknown as StrategyFlowDocument;
        const nextDraft = buildDraftAfterStepAdd(flatDraft, {
          subPhaseId: subPhase.id,
          phaseId: phase.id,
          insertAfterStepId: anchorStep.id,
          title,
          description,
        });

        const nextDoc = migrateToV3({
          phases: nextDraft.phases?.map((draftPhase) => ({ ...draftPhase })),
          steps: nextDraft.steps?.map((draftStep) => ({ ...draftStep })),
          edges: nextDraft.edges,
          workflow: nextDraft.workflow,
          execution: nextDraft.execution as StrategyFlowDocumentV3["execution"],
          journey_description: nextDraft.journey_description,
        });
        setCurrentDocument(nextDoc);

        const payloadDraft = buildDraftPayloadForNewlyAddedSteps(
          flatDraft,
          nextDraft,
        );

        beginDraftPutTracking();
        await updateJourneyDraft(
          journeyId,
          payloadDraft as unknown as Record<string, unknown>,
          undefined,
          draftStreamHandlers ?? undefined,
        );
        onDraftUpdated?.();
        void refreshRepublishEligibility();
      } catch (err) {
        setCurrentDocument(previousDoc);
        console.warn(
          "[HierarchicalJourneyFlowView] Failed to save journey draft after add step:",
          err,
        );
      } finally {
        endDraftPutTracking();
      }
    },
    [
      beginDraftPutTracking,
      journeyId,
      isJourneyReadOnly,
      currentDocument,
      endDraftPutTracking,
      updateJourneyDraft,
      draftStreamHandlers,
      onDraftUpdated,
      refreshRepublishEligibility,
    ],
  );

  if ((currentDocument?.phases?.length ?? 0) === 0) {
    return <JourneyFlowEmptyState />;
  }

  // Store localized tab labels for consistent comparisons throughout component
  const journeyTabLabel = tTooltip("journey?.journeyTab");
  const deliverablesTabLabel = tTooltip("journey?.deliverablesTab");

  return (
    <TemplatePreviewContext.Provider value={isJourneyReadOnly}>
      <StepMenuContext.Provider
        value={{
          openMenuKey: openStepMenuKey,
          setOpenMenuKey: setOpenStepMenuKey,
        }}
      >
        <div className="flex flex-col flex-1 min-h-0 bg-[var(--color-bg-subtle)] relative">
          {/* Header Content - Transparent */}
          <div
            className="flex items-center justify-between px-6 py-4 bg-[var(--color-bg-white)] dark:bg-[var(--color-bg-default)] border-b border-[var(--color-border-default)]"
            style={{
              scrollbarWidth: "thin",
            }}
          >
            <div className="flex flex-col gap-0.5">
              <h1 className="text-lg font-semibold text-[var(--color-text-default)]">
                {journeyTitle || "Your Journey Plan"}
              </h1>
              <p className="text-sm text-[var(--color-text-muted)] leading-5">
                {(() => {
                  const desc =
                    currentDocument.journey_description ||
                    `An agentic AI journey using ${totalAgents}+ agents`;
                  if (desc.length <= 70) return desc;
                  return showFullDescription ? desc : `${desc.slice(0, 70)}...`;
                })()}
                {(
                  currentDocument.journey_description ||
                  `An agentic AI journey using ${totalAgents}+ agents`
                ).length > 70 &&
                  (showFullDescription ? (
                    <button
                      className="text-[var(--color-text-muted)] font-bold hover:text-[var(--color-text-default)] ml-1 whitespace-nowrap inline-flex items-center gap-1 align-baseline"
                      onClick={() => setShowFullDescription(false)}
                    >
                      <span>{tJourney("actions?.showLess")}</span>
                      <img
                        src={img("journey-showmore.svg")}
                        alt=""
                        className="w-4 h-4 rotate-180"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <button
                      className="text-[var(--color-text-muted)] font-medium hover:text-[var(--color-text-default)] ml-1 whitespace-nowrap inline-flex items-center gap-1 align-baseline"
                      onClick={() => setShowFullDescription(true)}
                    >
                      <span>{tJourney("actions?.showMore")}</span>
                      <img
                        src={img("journey-showmore.svg")}
                        alt=""
                        className="w-4 h-4"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
              </p>
            </div>

            {!isJourneyReadOnly && (
              <div className="project-actions flex items-center gap-3">
                <div className="flex items-center border border-[var(--color-border-default)] rounded-lg bg-[var(--color-bg-white)]">
                  {/* Project settings */}
                  {isTemplateOpened.includes("template") ? (
                    ""
                  ) : (
                    <AppTooltip
                      content={
                        isCollabChat
                          ? tTooltip("journey?.notAvailableInCollabChat")
                          : isJourneyInExecutionMode
                            ? tTooltip("journey?.notAvailableDuringExecution")
                            : tTooltip("journey?.projectSettings")
                      }
                    >
                      <button
                        className={`p-2.5 transition-colors rounded-l-lg ${isCollabChat || isJourneyInExecutionMode ? "opacity-40 cursor-not-allowed" : "hover:bg-[var(--color-bg-subtle)] hover:font-bold"}`}
                        disabled={isCollabChat || isJourneyInExecutionMode}
                        onClick={() => onFileExplorerClick?.()}
                      >
                        <img
                          src={img("file-explorer-journey.svg")}
                          alt={tTooltip("journey?.projectSettings")}
                          className="w-5 h-5"
                        />
                      </button>
                    </AppTooltip>
                  )}

                  <div className="w-px h-6 bg-[var(--color-border-default)]" />

                  <AppTooltip
                    content={
                      isCollabChat
                        ? tTooltip("journey?.notAvailableInCollabChat")
                        : currTemplateId
                          ? tTooltip("journey?.changesAutoSaved", {
                              defaultValue: "Your changes are auto-saved",
                            })
                          : tTooltip("journey?.save")
                    }
                  >
                    <button
                      className={`p-2.5 transition-colors ${isCollabChat || currTemplateId ? "opacity-40 cursor-not-allowed" : "hover:bg-[var(--color-bg-subtle)] hover:font-bold"}`}
                      disabled={isCollabChat || Boolean(currTemplateId)}
                      onClick={() => onSaveJourney?.()}
                    >
                      <img
                        src={img("journey-save.svg")}
                        alt={tTooltip("journey?.save")}
                        className="w-5 h-5"
                      />
                    </button>
                  </AppTooltip>

                  <div className="w-px h-6 bg-[var(--color-border-default)]" />

                  <AppTooltip
                    content={
                      isCollabChat
                        ? tTooltip("journey?.notAvailableInCollabChat")
                        : tTooltip("journey?.moreOptions")
                    }
                  >
                    <button
                      ref={moreOptionsButtonRef}
                      className={`p-2.5 transition-colors rounded-r-lg ${isCollabChat ? "opacity-40 cursor-not-allowed" : "hover:bg-[var(--color-bg-subtle)] hover:font-bold"}`}
                      disabled={isCollabChat}
                      onClick={() => setIsHeaderMenuOpen((prev) => !prev)}
                    >
                      <img
                        src={img("journey-vertical.svg")}
                        alt=""
                        className="w-5 h-5"
                      />
                    </button>
                  </AppTooltip>
                </div>

                <HeaderMoreOptionsMenu
                  isOpen={isHeaderMenuOpen}
                  onClose={() => setIsHeaderMenuOpen(false)}
                  triggerRef={moreOptionsButtonRef}
                  onPublishTemplate={openPublishTemplateDialog}
                  isPublishingTemplate={
                    isPublishingTemplate || isDraftPutInFlight
                  }
                  currTemplateStatus={templateStatus}
                  hasUnsubmittedJourneyChanges={hasUnsubmittedJourneyChanges}
                  onRepublishTemplate={onRepublishTemplate}
                  isCollabChat={isCollabChat}
                  isRunOrRerunEnabled={isRunOrRerunEnabled}
                  onViewComments={onViewComments}
                  onShareSession={
                    !isJourneyReadOnly &&
                    !isTemplatePreview &&
                    !currTemplateId &&
                    chatSessionId
                      ? onShareSession
                      : undefined
                  }
                  isShareDisabled={isShareDisabled}
                />

                {/* Run / Re-Run button. Label is step-level (every step in a
              terminal state ⇒ "Re-Run"). Enable predicate (`isRunOrRerunEnabled`)
              ORs the journey-status gate with the same step-level rerun
              signal so the button stays clickable when all steps are
              terminal even if the backend hasn't rolled the journey-level
              status up to a value our whitelist recognizes. The disabled-
              state tooltip is context-aware so the user knows exactly why
              it's not clickable instead of just guessing. */}
                {isExecutingRun && !isExecutionPaused ? (
                  <AppTooltip
                    content={
                      isCollabChat
                        ? tTooltip("journey?.notAvailableReadOnlyShared")
                        : isPausePending
                          ? tTooltip("journey?.pausePending")
                          : tTooltip("journey?.pauseExecution")
                    }
                  >
                    <button
                      className="ml-3 flex items-center justify-center gap-1.5"
                      disabled={isCollabChat || isPausePending}
                      aria-disabled={isCollabChat || isPausePending}
                      style={{
                        background:
                          isCollabChat || isPausePending
                            ? "rgb(167, 216, 222)"
                            : "#E87B45",
                        color: "rgb(255, 255, 255)",
                        fontWeight: 400,
                        borderRadius: "12px",
                        minWidth: "64px",
                        height: "42px",
                        lineHeight: 1,
                        borderWidth: "medium",
                        borderStyle: "none",
                        borderColor: "currentcolor",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                        letterSpacing: 0,
                        paddingInline: "14px",
                        paddingBlock: 0,
                        cursor:
                          isCollabChat || isPausePending
                            ? "not-allowed"
                            : "pointer",
                        transition: "background 0.2s",
                        opacity: isCollabChat || isPausePending ? 0.75 : 1,
                      }}
                      onClick={handlePauseExecution}
                    >
                      {isPausePending && (
                        <svg
                          className="animate-spin"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        >
                          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                        </svg>
                      )}
                      {tTooltip("journey?.pauseButton")}
                    </button>
                  </AppTooltip>
                ) : isExecutionPaused ? (
                  <AppTooltip
                    content={
                      isCollabChat
                        ? tTooltip("journey?.notAvailableReadOnlyShared")
                        : isResumePending
                          ? tTooltip("journey?.resumePending")
                          : tTooltip("journey?.resumeExecution")
                    }
                  >
                    <button
                      className="ml-3 flex items-center justify-center gap-1.5"
                      disabled={isCollabChat || isResumePending}
                      aria-disabled={isCollabChat || isResumePending}
                      style={{
                        background:
                          isCollabChat || isResumePending
                            ? "rgb(167, 216, 222)"
                            : "#46AFB8",
                        color: "rgb(255, 255, 255)",
                        fontWeight: 400,
                        borderRadius: "12px",
                        minWidth: "64px",
                        height: "42px",
                        lineHeight: 1,
                        borderWidth: "medium",
                        borderStyle: "none",
                        borderColor: "currentcolor",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                        letterSpacing: 0,
                        paddingInline: "14px",
                        paddingBlock: 0,
                        cursor:
                          isCollabChat || isResumePending
                            ? "not-allowed"
                            : "pointer",
                        transition: "background 0.2s",
                        opacity: isCollabChat || isResumePending ? 0.75 : 1,
                      }}
                      onClick={handleResumeExecution}
                    >
                      {isResumePending && (
                        <svg
                          className="animate-spin"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        >
                          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                        </svg>
                      )}
                      {tTooltip("journey?.resumeButton")}
                    </button>
                  </AppTooltip>
                ) : (
                  <AppTooltip
                    content={
                      isCollabChat
                        ? tTooltip("journey?.runNotAvailableReadOnlyShared")
                        : !chatSessionId || !journeyId
                          ? tTooltip("journey?.openJourneyToEnableRun")
                          : !isRunOrRerunEnabled && !isJourneyApproved
                            ? tTooltip("journey?.approvePlanToEnableRun")
                            : !isRunOrRerunEnabled && !isStreamCheckPassed
                              ? tTooltip("journey?.runAvailableAfterPlanning")
                              : !isRunOrRerunEnabled
                                ? tTooltip("journey?.runUnavailableCurrentState")
                                : ""
                    }
                  >
                    <button
                      className="ml-3 flex items-center justify-center"
                      disabled={isCollabChat || !isRunOrRerunEnabled}
                      aria-disabled={isCollabChat || !isRunOrRerunEnabled}
                      style={{
                        background:
                          !isCollabChat && isRunOrRerunEnabled
                            ? "#46AFB8"
                            : "rgb(167, 216, 222)",
                        color: "rgb(255, 255, 255)",
                        fontWeight: 400,
                        borderRadius: "12px",
                        minWidth: "64px",
                        height: "42px",
                        lineHeight: 1,
                        borderWidth: "medium",
                        borderStyle: "none",
                        borderColor: "currentcolor",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                        letterSpacing: 0,
                        paddingInline: "14px",
                        paddingBlock: 0,
                        cursor:
                          !isCollabChat && isRunOrRerunEnabled
                            ? "pointer"
                            : "not-allowed",
                        transition: "background 0.2s",
                        opacity:
                          !isCollabChat && isRunOrRerunEnabled ? 1 : 0.75,
                      }}
                      onClick={handleRunSelectedSteps}
                    >
                      {isRerunMode ? tTooltip("journey?.reruns") : tTooltip("journey?.runs")}
                    </button>
                  </AppTooltip>
                )}
              </div>
            )}
          </div>
          {/* Tab Navigation Bar - Transparent */}
          <div
            className="border-b border-[var(--color-border-default)] journey-dotted-surface"
            style={{
              scrollbarWidth: "thin",
            }}
          >
            <div className="flex items-center justify-between px-6">
              <div className="flex items-center gap-8">
                {[0, 1].map((tabIndex) => {
                  const tabId = tabIndex === 0 ? "journey" : "deliverables";
                  const tabLabel = tabIndex === 0 ? journeyTabLabel : deliverablesTabLabel;
                  const isJourneyDisabled = isCollabChat && tabIndex === 0;
                  const isDeliverablesDisabled =
                    !isCollabChat &&
                    tabIndex === 1 &&
                    !journeyRunStarted;
                  const isDisabled =
                    isJourneyDisabled || isDeliverablesDisabled;
                  return (
                    <div key={tabIndex} className="relative group">
                      <button
                        aria-disabled={isDisabled}
                        onMouseEnter={() => {
                          if (isDisabled && tabIndex === 1)
                            setShowDeliverablesTooltip(true);
                          if (isDisabled && tabIndex === 0)
                            setShowJourneyDisabledTooltip(true);
                        }}
                        onMouseLeave={() => {
                          if (tabIndex === 1)
                            setShowDeliverablesTooltip(false);
                          if (tabIndex === 0)
                            setShowJourneyDisabledTooltip(false);
                        }}
                        onFocus={() => {
                          if (isDisabled && tabIndex === 1)
                            setShowDeliverablesTooltip(true);
                          if (isDisabled && tabIndex === 0)
                            setShowJourneyDisabledTooltip(true);
                        }}
                        onBlur={() => {
                          if (tabIndex === 1)
                            setShowDeliverablesTooltip(false);
                          if (tabIndex === 0)
                            setShowJourneyDisabledTooltip(false);
                        }}
                        onClick={() => {
                          if (isDisabled) {
                            if (tabIndex === 1)
                              setShowDeliverablesTooltip(true);
                            if (tabIndex === 0)
                              setShowJourneyDisabledTooltip(true);
                            return;
                          }
                          setShowDeliverablesTooltip(false);
                          setShowJourneyDisabledTooltip(false);
                          setActiveTab(tabId);
                          // Intentionally do NOT reset `isJourneyModeView`
                          // when leaving the Journey tab — preserving it
                          // lets the user return to whichever sub-mode
                          // (Section or Flow) they were last in. The
                          // Section/Flow render branches are both gated on
                          // `activeTab === "journey"`, so the flag has no
                          // visual effect while another tab is active. The
                          // collab-chat invariant that forces Section mode
                          // is enforced by its own effect (see the
                          // `useEffect` on `isCollabChat` earlier in this
                          // component), so the mode flag is safe to leave
                          // untouched here.
                        }}
                        className={`relative py-4 text-base transition-colors ${
                          isDisabled
                            ? "font-normal text-[var(--color-text-muted)] opacity-40 cursor-not-allowed"
                            : activeTab === tabId
                              ? "font-bold text-[var(--color-text-default)]"
                              : "font-normal text-[var(--color-text-muted)] hover:text-[var(--color-text-default)]"
                        }`}
                      >
                        {tabLabel}
                        {activeTab === tabId && !isDisabled && (
                          <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[var(--color-primary)] rounded-t-sm" />
                        )}
                      </button>
                      {isDisabled && tabIndex === 1 && (
                        <div
                          className={`journey-flow-deliverables-tooltip app-uniform-tooltip app-uniform-tooltip--nowrap ${showDeliverablesTooltip ? "block" : "hidden"} group-hover:block`}
                        >
                          {tTooltip("journey?.deliverablesAvailableAfterExecution")}
                        </div>
                      )}
                      {isDisabled && tabIndex === 0 && (
                        <div
                          className={`journey-flow-deliverables-tooltip app-uniform-tooltip app-uniform-tooltip--nowrap ${showJourneyDisabledTooltip ? "block" : "hidden"} group-hover:block`}
                        >
                          {tTooltip("journey?.journeyDisabledInCollab")}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Collapse / Expand All toggle — shown on Journey section and flow views */}
              {activeTab === "journey" && (
                <div className="flex items-center gap-2 py-2">
                  <button
                    className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text-default)] transition-colors"
                    onClick={handleToggleAll}
                  >
                    {tJourney(
                      isAllCollapsed
                        ? "hierarchy?.expandAll"
                        : "hierarchy?.collapseAll",
                    )}
                  </button>
                  <button
                    className="w-8 h-8 flex items-center justify-center rounded-[6px] border border-[var(--color-border-default)] hover:bg-[var(--color-bg-subtle)] transition-colors"
                    title={
                      isAllCollapsed
                        ? tTooltip("journey?.expandAllPhases")
                        : tTooltip("journey?.collapseAllPhases")
                    }
                    onClick={handleToggleAll}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      style={{
                        transform: isAllCollapsed ? "rotate(180deg)" : "none",
                        transition: "transform 0.2s ease",
                      }}
                    >
                      <path
                        d="M11 9L8 6L5 9"
                        stroke="var(--color-text-muted)"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M11 13L8 10L5 13"
                        stroke="var(--color-text-muted)"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Deliverables tab - FullScreenMarkdownPreview */}
          {activeTab === "deliverables" && journeyRunStarted && (
            <div className="flex-1 overflow-hidden relative">
              <FullScreenMarkdownPreview
                chatSessionId={chatSessionId}
                projectId={projectId}
                onOpenPublishedCode={onOpenPublishedCode}
                onClose={() => {
                  if (!isCollabChat) {
                    setActiveTab("journey");
                  }
                }}
              />
            </div>
          )}

          {/* Diff tab — commit-compare powered by local JSON responses */}
          {activeTab === "diff" && (
            <div
              className="flex-1 overflow-hidden relative flex flex-col"
              style={{ minHeight: 0 }}
            >
              {/* Branch commit SHAs */}
              {branchCommitShas && (
                <div className="shrink-0 px-4 py-2 text-xs text-[var(--color-text-muted)] bg-[var(--color-bg-subtle)] border-b border-[var(--color-border-default)]">
                  <span className="font-medium">Branch:</span>{" "}
                  {branchCommitShas.branch}
                  {" · "}
                  <span className="font-medium">Current:</span>{" "}
                  {branchCommitShas.current_commit_sha}
                  {" · "}
                  <span className="font-medium">Previous:</span>{" "}
                  {branchCommitShas.previous_commit_sha ?? "N/A"}
                </div>
              )}

              {/* Error */}
              {diffError && (
                <div className="shrink-0 px-4 py-2 text-xs text-red-600 bg-red-50 border-b border-red-200">
                  {diffError}
                </div>
              )}

              {/* Source-tree-like changed files + Monaco Diff */}
              <div
                className="flex-1 flex overflow-hidden"
                style={{ minHeight: 0 }}
              >
                <div className="w-72 shrink-0 border-r border-[var(--color-border-default)] bg-[var(--color-bg-white)] overflow-auto">
                  {diffFileTree.length > 0 ? (
                    <ul className="py-1">
                      {(() => {
                        const renderTree = (
                          nodes: DiffTreeNode[],
                          depth: number,
                        ): React.ReactNode =>
                          nodes.map((node) => {
                            if (!node.isFile) {
                              const isExpanded = expandedFolderPaths.has(
                                node.fullPath,
                              );

                              return (
                                <li key={node.fullPath}>
                                  <button
                                    type="button"
                                    className="w-full text-left py-1.5 pr-3 text-xs hover:bg-[var(--color-bg-subtle)] transition-colors"
                                    style={{
                                      paddingLeft: `${8 + depth * 14}px`,
                                      color: "var(--color-text-muted)",
                                    }}
                                    onClick={() =>
                                      toggleDiffFolder(node.fullPath)
                                    }
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="inline-block w-3 text-center text-[10px]">
                                        {isExpanded ? "▾" : "▸"}
                                      </span>
                                      <span className="inline-block w-3 text-center">
                                        📁
                                      </span>
                                      <span className="truncate font-medium">
                                        {node.name}
                                      </span>
                                    </div>
                                  </button>

                                  {isExpanded && node.children.length > 0 ? (
                                    <ul>
                                      {renderTree(node.children, depth + 1)}
                                    </ul>
                                  ) : null}
                                </li>
                              );
                            }

                            const file = node.file;
                            if (!file) return null;

                            const isSelected =
                              selectedDiffFilename === file.filename;
                            const statusBadge = getDiffStatusBadge(file.status);

                            return (
                              <li key={node.fullPath}>
                                <button
                                  type="button"
                                  className="w-full text-left py-1.5 pr-2 text-xs border-l-2 transition-colors"
                                  style={{
                                    paddingLeft: `${22 + depth * 14}px`,
                                    borderLeftColor: isSelected
                                      ? "#46AFB8"
                                      : "transparent",
                                    backgroundColor: isSelected
                                      ? "rgba(70, 175, 184, 0.08)"
                                      : "transparent",
                                    color: "var(--color-text-default)",
                                  }}
                                  onClick={() =>
                                    handleSelectDiffFile(file.filename)
                                  }
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="inline-block w-3 text-center text-[10px]">
                                      📄
                                    </span>
                                    <span className="truncate flex-1">
                                      {node.name}
                                    </span>
                                    <span
                                      className="text-[10px] font-semibold"
                                      style={{ color: statusBadge.color }}
                                    >
                                      {statusBadge.label}
                                    </span>
                                  </div>
                                </button>
                              </li>
                            );
                          });

                        return renderTree(diffFileTree, 0);
                      })()}
                    </ul>
                  ) : (
                    <div className="h-full flex items-center justify-center px-4 text-center text-xs text-[var(--color-text-muted)]">
                      Changed files will appear here after comparing commits.
                    </div>
                  )}
                </div>

                <div className="flex-1" style={{ minHeight: 0 }}>
                  {diffOriginalContent !== null &&
                  diffModifiedContent !== null ? (
                    <DiffEditor
                      height="100%"
                      language="typescript"
                      original={diffOriginalContent}
                      modified={diffModifiedContent}
                      options={{
                        readOnly: true,
                        renderSideBySide: true,
                        minimap: { enabled: false },
                        scrollBeyondLastLine: false,
                        fontSize: 13,
                        wordWrap: "on",
                      }}
                    />
                  ) : isLoadingDiffFile || isComparingCommits ? (
                    <div className="h-full flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                      Loading diff…
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-[var(--color-text-muted)]">
                      <svg
                        width="40"
                        height="40"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                      <span className="text-sm">
                        Paste two commit links and click Compare.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Phases List - with zoom transform and dot background */}
          {activeTab === "journey" && isJourneyModeView ? (
            <HierarchicalJourneyFlowMode
              document={currentDocument}
              journeyId={journeyId}
              journeyTiming={journeyTiming}
              onStepClick={onStepClick}
              onSubStepClick={onSubStepClick}
              onAddStep={isJourneyReadOnly ? undefined : handleAddStep}
              onExitMode={() => {
                setIsJourneyModeView(false);
                setDependencyView("section");
              }}
              getPhaseColor={getPhaseColor}
              colorWithOpacity={colorWithOpacity}
              fitViewRequest={flowFitViewRequest}
              isPanModeActive={isPanModeActive}
              onTogglePanMode={() => setIsPanModeActive((prev) => !prev)}
              isCollapsedAll={isFlowCollapsedAll}
              zoomLevel={zoomLevel}
              onSelectedActivityIdsChange={setSelectedGroupedStepIds}
            />
          ) : activeTab === "journey" ? (
            <JourneySectionReactFlowView
              key={sectionViewRefreshKey}
              document={currentDocument}
              expandedPhases={expandedPhases}
              focusedPhaseId={focusedPhaseId}
              focusedSubPhaseId={focusedSubPhaseId}
              focusedStepId={focusedStepId}
              isViewTask={isViewTask}
              isPanModeActive={isPanModeActive}
              zoomLevel={zoomLevel}
              fitViewRequest={sectionFitViewRequest}
              phaseCardRefs={phaseCardRefs}
              onToggleExpand={togglePhaseExpand}
              onStepClick={onStepClick}
              onSubStepClick={onSubStepClick}
              onDeleteStep={isJourneyReadOnly ? undefined : handleDeleteStep}
              onAddStep={isJourneyReadOnly ? undefined : handleAddStep}
              onRunStep={isJourneyReadOnly ? undefined : handleRunSingleStep}
              liveStatusByStepId={liveStatusByStepId}
              isAddActivityDisabled={
                isJourneyReadOnly || isJourneyInExecutionMode || isCollabChat
              }
              onSelectedStepIdsChange={setSelectedGroupedStepIds}
            />
          ) : null}

          {/* Bottom Toolbar - Zoom Controls */}
          {activeTab === "journey" && (
            <>
              {!isJourneyReadOnly && (
                <div className="journey-bottom-gradient absolute bottom-0 left-0 right-0 pointer-events-none h-[133px] rounded-[8px]" />
              )}
              <div className="absolute bottom-2 left-2 flex items-center gap-2 z-10">
                {/* Zoom and Pan Controls Group */}
                <div className="flex items-center bg-[var(--color-bg-default)] border border-[var(--color-border-default)] rounded-lg">
                  <AppTooltip content={tTooltip("journey?.zoomOut")}>
                    <button
                      onClick={handleZoomOut}
                      disabled={zoomLevel <= MIN_ZOOM}
                      className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <img
                        src={img("journey-zoom-out.svg")}
                        alt="Zoom Out"
                        className="w-[18px] h-[18px]"
                      />
                    </button>
                  </AppTooltip>

                  <AppTooltip content={tTooltip("journey?.zoomIn")}>
                    <button
                      onClick={handleZoomIn}
                      disabled={zoomLevel >= MAX_ZOOM}
                      className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <img
                        src={img("journey-zoom-in.svg")}
                        alt="Zoom In"
                        className="w-[18px] h-[18px]"
                      />
                    </button>
                  </AppTooltip>

                  <AppTooltip content={tTooltip("journey?.fitToView")}>
                    <button
                      onClick={handleFitView}
                      className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors"
                    >
                      <img
                        src={img("journey-maximise.svg")}
                        alt="Fit to View"
                        className="w-[18px] h-[18px]"
                      />
                    </button>
                  </AppTooltip>

                  <AppTooltip content={tTooltip("journey?.pan")}>
                    <button
                      aria-pressed={isPanModeActive}
                      onClick={() => setIsPanModeActive((prev) => !prev)}
                      className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors"
                      style={
                        isPanModeActive
                          ? { backgroundColor: "var(--color-bg-subtle)" }
                          : undefined
                      }
                    >
                      <img
                        src={img("journey-hand-move.svg")}
                        alt="Pan"
                        className="w-[18px] h-[18px]"
                      />
                    </button>
                  </AppTooltip>

                  <div className="w-px h-6 bg-[var(--color-border-default)]" />

                  <AppTooltip content={tTooltip("journey?.viewOptions")}>
                    <button
                      ref={viewOptionsButtonRef}
                      onClick={() => setIsViewOptionsOpen(!isViewOptionsOpen)}
                      className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors"
                    >
                      <img
                        src={img("journey-sliders.svg")}
                        alt="View Options"
                        className="w-[18px] h-[18px]"
                      />
                    </button>
                  </AppTooltip>

                  <div className="w-px h-6 bg-[var(--color-border-default)]" />

                  <AppTooltip content={tTooltip("journey?.refresh")}>
                    <button className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors">
                      <img
                        src={img("journey-info-corner.svg")}
                        alt="Refresh"
                        className="w-[18px] h-[18px]"
                      />
                    </button>
                  </AppTooltip>
                </div>

                {/* View Options Dropdown */}
                <ViewOptionsDropdown
                  isOpen={isViewOptionsOpen}
                  onClose={() => setIsViewOptionsOpen(false)}
                  triggerRef={viewOptionsButtonRef}
                  workflowView={workflowView}
                  dependencyView={dependencyView}
                  onWorkflowViewChange={setWorkflowView}
                  onDependencyViewChange={setDependencyView}
                  onSectionClick={() => setIsJourneyModeView(false)}
                  onFlowClick={() => {
                    if (isCollabChat) return;
                    setActiveTab("journey");
                    setIsJourneyModeView(true);
                  }}
                />
              </div>
            </>
          )}

          {/* Fallback modal: shown only when BFF MCP UI generation failed and no chat UI is available */}
          {pendingHitl && !pendingHitl.mcpContent && (
            <HitlActionModal
              request={pendingHitl}
              onDecision={handleHitlDecision}
            />
          )}

          <PublishTemplateDialog
            isOpen={isPublishTemplateDialogOpen}
            step={publishTemplateStep}
            form={publishTemplateForm}
            adminUsers={adminUsers}
            isLoadingAdminUsers={isLoadingAdminUsers}
            isPublishing={isPublishingTemplate || isDraftPutInFlight}
            isJourneyApproved={isJourneyApproved}
            existingTemplateNames={existingTemplateNames}
            sourceType={
              readOnlyTemplateContext?.sourceType ??
              journeyTiming?.source_type ??
              "User-created"
            }
            readOnly={isTemplateDetailsReadOnly}
            readOnlyData={readOnlyTemplateContext ?? undefined}
            emDuplicateCheck={emDuplicateCheck}
            isCheckingDuplicate={isCheckingDuplicate}
            onClose={() => {
              setIsPublishTemplateDialogOpen(false);
              setIsTemplateDetailsReadOnly(false);
              setReadOnlyTemplateContext(null);
            }}
            onChange={handlePublishTemplateFormChange}
            onPublish={handlePublishTemplate}
            showTemplateError={showTemplateError}
          />

          <PublishTemplateSuccessDialog
            isOpen={isPublishTemplateSuccessDialogOpen}
            onClose={() => setIsPublishTemplateSuccessDialogOpen(false)}
            isPrivate={isPrivatePublishSuccess}
            templateName={
              publishTemplateForm.templateName.trim() || journeyTitle?.trim() || ""
            }
            onGoToMyTemplates={() => {
              setIsPublishTemplateSuccessDialogOpen(false);
              setIsRepublishSuccess(false);
              navigate(`${ROUTE_PATHS.PROMPT_LIBRARY}?tab=journey&view=my`);
            }}
          />

          {/* Journey Elapsed Timer – hidden in template preview */}
          {journeyId && !isTemplatePreview && (
            <div className="absolute bottom-4 right-4 z-30 pointer-events-auto">
              <JourneyElapsedTimer
                journeyId={journeyId}
                journeyTiming={journeyTiming}
                isExecutionCompleted={isAllStepsCompleted}
              />
            </div>
          )}
        </div>
      </StepMenuContext.Provider>
    </TemplatePreviewContext.Provider>
  );
};

export default HierarchicalJourneyFlowView;
