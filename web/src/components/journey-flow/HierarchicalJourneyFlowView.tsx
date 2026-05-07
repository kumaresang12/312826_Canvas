import AppTooltip from "../AppTooltip";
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
  const [name, setName] = useState("Capacity Validation Check");
  const [desc, setDesc] = useState(
    "Ensures tasks or workflows do not exceed available system",
  );
  return (
    <div className="relative pt-3">
      {/* New Activity Badge */}
      <div className="absolute top-0 left-3 z-10">
        <span
          className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium"
          style={{
            color: primaryColor,
            border: `1px solid ${primaryColor}`,
            backgroundColor: "var(--color-bg-default)",
          }}
        >
          New Activity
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
          placeholder="Enter activity name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        <textarea
          className="mt-2 w-full h-10 resize-none rounded border border-[var(--color-border-default)] bg-transparent px-2 py-1 text-[var(--color-text-muted)] text-xs font-normal outline-none"
          placeholder="Description"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          rows={2}
        />
      </div>

      {/* Save button */}
      <div className="absolute bottom-0 right-4 z-20 translate-y-1/2">
        <AppTooltip content="Save Activity">
          <button
            type="button"
            className="inline-flex items-center justify-center w-8 h-8 rounded border bg-[var(--color-bg-white)]"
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
      </div>

      {/* Cancel button */}
      <AppTooltip content="Cancel">
        <button
          type="button"
          className="absolute top-1 right-1 text-xs text-[var(--color-text-muted)]"
          onClick={() => onCancel?.()}
        >
          ✕
        </button>
      </AppTooltip>
    </div>
  );
};
/**
 * Hierarchical Journey Flow View
 *
 * Renders journey flow with V2.5 hierarchical structure:
 * Phase → SubPhase → Steps (no subSteps)
 *
 * Matching the UI design with:
 * - Collapsible phase cards
 * - Horizontal subphase cards within each phase
 * - Step lists within each subphase
 */

import React, {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import {
  MdExpandMore,
  MdExpandLess,
  MdCheck,
  MdInfo,
  MdOutlineRefresh,
} from "react-icons/md";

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
import HierarchicalJourneyFlowMode from "./HierarchicalJourneyFlowMode";
import FullScreenMarkdownPreview from "../FullScreenMarkdownPreview";
import agentIcon from "../../icons/agent.svg";
import definedIcon from "../../icons/defined.svg";
import draftIcon from "../../icons/edit-02.svg";
import readyForExecutionIcon from "../../icons/ready-for-execution.svg";
import reviewIcon from "../../icons/review.svg";
import xCloseIcon from "../../icons/x-close.svg";
import { useStepProgress } from "../../stores/stepProgressStore";
import { useCanvasSessionStore } from "../../stores/canvasSessionStore";
import { useDraftStreamStore } from "../../stores/useDraftStreamStore";
import { useStrategyFlowStore } from "../../stores/strategyFlowStore";
import {
  PublishedCodeSource,
  useGetJourneyDraft,
  useUpdateJourneyDraft,
} from "@/api/session-api";

import JourneyFlowEmptyState from "./JourneyFlowEmptyState";

// =============================================================================
// Types
// =============================================================================

interface HierarchicalJourneyFlowViewProps {
  document: StrategyFlowDocumentV3;
  journeyTitle?: string;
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
  isReadOnly?: boolean;
  journeyRunStarted?: boolean;
  chatSessionId?: string;
  projectId?: string;
  onOpenPublishedCode?: (request: {
    source: PublishedCodeSource;
    folderPath?: string;
    repoId?: string;
    ref?: string;
    stepId?: string;
    phaseTitle: string;
    stepTitle: string;
  }) => void;
}

interface PhaseCardProps {
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isExpanded: boolean;
  isTaskFocused?: boolean;
  focusedSubPhaseId?: string;
  focusedStepId?: string;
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
  liveStatusByStepId: Map<string, string>;
}

interface JourneyLocationState {
  isViewTask?: boolean;
  step_id?: string;
}

interface SubPhaseCardProps {
  subPhase: StrategyFlowSubPhase;
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isTaskFocused?: boolean;
  focusedStepId?: string;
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
  liveStatusByStepId: Map<string, string>;
}

interface StepItemProps {
  step: StrategyFlowStep;
  subPhase: StrategyFlowSubPhase;
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isTaskFocused?: boolean;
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
  liveStatusByStepId: Map<string, string>;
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

function buildDraftAfterStepDelete(
  draft: StrategyFlowDocument,
  stepId: string,
): StrategyFlowDocument {
  const removedStepIds = collectRemovedStepIds(draft, stepId);
  const removedDraft = removeStep(draft, stepId, {
    removeDescendants: true,
    skipRenumbering: true,
  });

  return {
    ...removedDraft,
    phases: removeStepReferencesFromPhases(removedDraft.phases, removedStepIds),
  };
}

interface DragPanState {
  pointerId: number;
  startX: number;
  startY: number;
  scrollLeft: number;
  scrollTop: number;
}

function useDragToPan(
  containerRef: React.RefObject<HTMLDivElement>,
  isEnabled: boolean,
): { isDragging: boolean; overlayProps: React.HTMLAttributes<HTMLDivElement> } {
  const dragStateRef = useRef<DragPanState | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const nextCursor = isDragging ? "grabbing" : "";
    const previousBodyCursor = document.body.style.cursor;
    const previousDocumentCursor = document.documentElement.style.cursor;

    document.body.style.cursor = nextCursor;
    document.documentElement.style.cursor = nextCursor;

    return () => {
      document.body.style.cursor = previousBodyCursor;
      document.documentElement.style.cursor = previousDocumentCursor;
    };
  }, [isDragging, isEnabled]);

  const endDrag = useCallback(
    (target?: EventTarget | null, pointerId?: number) => {
      if (
        target instanceof Element &&
        typeof pointerId === "number" &&
        target.hasPointerCapture(pointerId)
      ) {
        target.releasePointerCapture(pointerId);
      }

      dragStateRef.current = null;
      setIsDragging(false);
    },
    [],
  );

  useEffect(() => {
    if (isEnabled) {
      return;
    }

    dragStateRef.current = null;
    setIsDragging(false);
  }, [isEnabled]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isEnabled || event.button !== 0 || !containerRef.current) {
        return;
      }

      dragStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        scrollLeft: containerRef.current.scrollLeft,
        scrollTop: containerRef.current.scrollTop,
      };
      setIsDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
    },
    [containerRef, isEnabled],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const dragState = dragStateRef.current;
      if (
        !isEnabled ||
        !containerRef.current ||
        !dragState ||
        dragState.pointerId !== event.pointerId
      ) {
        return;
      }

      const deltaX = event.clientX - dragState.startX;
      const deltaY = event.clientY - dragState.startY;

      containerRef.current.scrollLeft = dragState.scrollLeft - deltaX;
      containerRef.current.scrollTop = dragState.scrollTop - deltaY;
      event.preventDefault();
    },
    [containerRef, isEnabled],
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      endDrag(event.currentTarget, event.pointerId);
    },
    [endDrag],
  );

  const onPointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      endDrag(event.currentTarget, event.pointerId);
    },
    [endDrag],
  );

  return {
    isDragging,
    overlayProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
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
  // First, try to get title from steps[0].title
  if (subPhase.steps && subPhase.steps.length > 0) {
    const firstStepTitle = extractDisplayText(subPhase.steps[0].title);
    if (firstStepTitle) {
      return firstStepTitle;
    }
  }

  // Fallback to subPhase.title if available
  const rawSubPhase = subPhase as unknown as Record<string, unknown>;
  const subPhaseTitleCandidates = [
    rawSubPhase.title,
    rawSubPhase.subPhaseTitle,
    rawSubPhase.sub_phase_title,
    rawSubPhase.name,
    rawSubPhase.label,
  ];

  const resolvedSubPhaseTitle = subPhaseTitleCandidates
    .map((candidate) => extractDisplayText(candidate))
    .find((candidate) => candidate != null);

  if (resolvedSubPhaseTitle) {
    return resolvedSubPhaseTitle;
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
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState({
    top: 0,
    left: 0,
    openUp: false,
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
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
    { id: "run", label: "Run", enabled: false },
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
}

const StepAddDropdown: React.FC<StepAddDropdownProps> = ({
  onAddActivity,
  onAddSubActivity: _onAddSubActivity,
  primaryColor = "var(--color-primary)",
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
                onClick={() => {
                  onAddActivity?.();
                  setIsOpen(false);
                }}
                className="text-[var(--color-text-default)] text-xs font-normal font-['Graphik'] leading-7"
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

// =============================================================================
// Step Item Component (Expandable with SubSteps)
// =============================================================================

const StepItem: React.FC<StepItemProps> = ({
  step,
  subPhase,
  phase,
  phaseIndex,
  isTaskFocused = false,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  liveStatusByStepId,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isStepSelected, setIsStepSelected] = useState(false);
  const [isStepHovered, setIsStepHovered] = useState(false);
  const [isStepFocused, setIsStepFocused] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [selectedSubStepId, setSelectedSubStepId] = useState<string | null>(
    null,
  );
  const [menuOpenForSubStep, setMenuOpenForSubStep] = useState<string | null>(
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
  const effectiveStatus = liveStatusByStepId.get(step.id) ?? step.status;
  const definitionStatus =
    ((step as Record<string, unknown>).definition_status as
      | string
      | undefined) ??
    ((step as Record<string, unknown>).definitionStatus as string | undefined);
  const hasAgent = Boolean(step.agent?.name);

  const statusText =
    effectiveStatus === "active" || effectiveStatus === "running"
      ? "In Progress"
      : effectiveStatus === "completed"
        ? "Completed"
        : "Yet to start";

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
    (title: string, description: string) => {
      const newItem = {
        id: `local-substep-${Date.now()}`,
        title: title || "Capacity Validation Check",
        description:
          description ||
          "Ensures tasks or workflows do not exceed available system",
      };
      setLocalSubSteps((prev) => [...prev, newItem]);
      setShowAddActivityInput(false);
    },
    [],
  );

  const handleAddSubActivity = useCallback(() => {
    console.log(`Add sub-activity for step: ${step.title}`);
  }, [step.title]);

  const handleMenuAction = useCallback(
    (action: string) => {
      console.log(`Step action: ${action} for step: ${step.title}`);

      if (action === "configure" || action === "edit") {
        onStepClick?.(step, subPhase, phase);
        return;
      }

      if (action === "delete") {
        void onDeleteStep?.(step, subPhase, phase);
      }
      // Other actions are intentionally disabled in the menu.
    },
    [step.title, step, subPhase, phase, onStepClick, onDeleteStep],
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
    isStepSelected || isStepHovered || isStepFocused || isTaskFocused;
  const showStepAddButton = isStepSelected || isStepHovered || isStepFocused;

  // Collapsed state - simple row with expand icon and title
  if (!isExpanded) {
    return (
      <div
        ref={stepContainerRef}
        className={`relative ${isStepSelected ? "z-20" : ""}`}
      >
        <div
          className="relative flex items-center gap-2 py-2 pl-2 pr-3 rounded cursor-pointer transition-colors"
          style={{
            backgroundColor: isStepActiveSurface
              ? "var(--color-bg-white)"
              : phaseStyles.activityBackgroundColor,
            border: `1px solid ${phaseStyles.strokeColor}`,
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
                setIsMenuOpen((prev) => !prev);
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
              onClose={() => setIsMenuOpen(false)}
              onAction={handleMenuAction}
              triggerRef={menuTriggerRef}
            />
          </div>

          {(showStepAddButton || showPlusOnHover) && !showAddActivityInput && (
            <div className="absolute -bottom-3 right-3 z-30">
              <StepAddDropdown
                onAddActivity={handleAddActivity}
                onAddSubActivity={handleAddSubActivity}
                primaryColor={phaseStyles.primaryColor}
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
      className={`relative ${isStepSelected ? "z-20" : ""}`}
    >
      {/* Step Header Card - Expanded */}
      <div
        className="relative rounded cursor-pointer transition-colors"
        style={{
          backgroundColor: isStepActiveSurface
            ? "var(--color-bg-white)"
            : phaseStyles.activityBackgroundColor,
          border: `1px solid ${phaseStyles.strokeColor}`,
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
                setIsMenuOpen((prev) => !prev);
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
              onClose={() => setIsMenuOpen(false)}
              onAction={handleMenuAction}
              triggerRef={menuTriggerRef}
            />
          </div>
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
          <span className="text-[var(--color-text-muted)]">|</span>
          <span className="flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: "#C3D3D5" }}
            />
            {statusText}
          </span>
        </div>

        {(showStepAddButton || showPlusOnHover) && !showAddActivityInput && (
          <div className="absolute -bottom-3 right-3 z-30">
            <StepAddDropdown
              onAddActivity={handleAddActivity}
              onAddSubActivity={handleAddSubActivity}
              primaryColor={phaseStyles.primaryColor}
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
            {step.subSteps?.map((subStep, _index) => {
              const isSelected = selectedSubStepId === subStep.id;
              const isSubStepMenuOpen = menuOpenForSubStep === subStep.id;
              return (
                <div
                  key={subStep.id}
                  className="relative flex items-center pl-4"
                >
                  {/* Horizontal connector line - L-shaped corner */}
                  <div
                    className="absolute left-0 top-1/2 w-4 h-0.5"
                    style={{ backgroundColor: phaseStyles.strokeColor }}
                  />

                  {/* SubStep Card */}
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
                      setSelectedSubStepId(subStep.id);
                      onSubStepClick?.(subStep, step);
                    }}
                  >
                    <MdExpandMore
                      style={{ color: phaseStyles.primaryColor }}
                      className="shrink-0"
                      size={16}
                    />
                    <AppTooltip
                      content={subStep.title}
                      wrapperClassName="flex-1 min-w-0"
                    >
                      <span
                        className="text-sm font-medium truncate block min-w-0"
                        style={{ color: phaseStyles.primaryColor }}
                      >
                        {subStep.title}
                      </span>
                    </AppTooltip>

                    {/* Menu button for SubStep */}
                    <button
                      ref={(el) => {
                        if (el) subStepMenuRefs.current.set(subStep.id, el);
                      }}
                      className="p-1 rounded hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpenForSubStep(
                          isSubStepMenuOpen ? null : subStep.id,
                        );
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
                      onClose={() => setMenuOpenForSubStep(null)}
                      onAction={(action) =>
                        handleSubStepMenuAction(action, subStep)
                      }
                      triggerRef={getSubStepMenuRef(subStep.id)}
                    />
                  </div>
                </div>
              );
            })}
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
                  <AppTooltip content={item.title} wrapperClassName="flex-1 min-w-0">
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
  focusedStepId,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  liveStatusByStepId,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const activitiesCount = useMemo(() => {
    return subPhase.steps?.length ?? 0;
  }, [subPhase]);

  const statusText =
    subPhase.status === "active"
      ? "In Progress"
      : subPhase.status === "completed"
        ? "Completed"
        : "Yet to start";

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
  const isActiveFocus = isHovered || isTaskFocused;

  return (
    <div className="relative pt-3">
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
          Sub Phase {subPhase.order}
        </span>
      </div>

      {/* SubPhase Card */}
      <div
        className="flex flex-col min-w-[280px] max-w-[280px] rounded overflow-visible p-2"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        style={{
          backgroundColor: "var(--color-bg-default)",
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
                alt="Activities"
                className="w-3 h-3"
                style={getPhaseIconStyle(phaseIndex)}
              />
              {activitiesCount} {activitiesCount === 1 ? 'Activity' : 'Activities'}
            </span>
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
          </div>
        </div>

        {/* Steps List - Expandable */}
        <div className="flex-1 p-2 pb-5 space-y-2 max-h-[400px]">
          {subPhase.steps?.map((step) => (
            <StepItem
              key={step.id}
              step={step}
              subPhase={subPhase}
              phase={phase}
              phaseIndex={phaseIndex}
              isTaskFocused={isTaskFocused && focusedStepId === step.id}
              onStepClick={onStepClick}
              onSubStepClick={onSubStepClick}
              onDeleteStep={onDeleteStep}
              liveStatusByStepId={liveStatusByStepId}
            />
          ))}
          {(!subPhase.steps || subPhase.steps.length === 0) && (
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
  containerRef,
  onToggleExpand,
  onStepClick,
  onSubStepClick,
  onDeleteStep,
  liveStatusByStepId,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const activitiesCount = useMemo(() => countActivities(phase), [phase]);
  const agentsCount = useMemo(() => countAgents(phase), [phase]);
  const subPhasesCount = phase.subPhases?.length ?? 0;

  // Determine phase state based on status
  const isActiveFocus = isHovered || isTaskFocused;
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
          Phase {phase.order}
        </span>
      </div>

      {/* Phase Card */}
      <div
        className="rounded-[8px] overflow-hidden transition-shadow cursor-pointer"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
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
                  alt="Sub-Phases"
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
                  {subPhasesCount === 1 ? 'Sub-Phase' : 'Sub-Phases'}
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
                  alt="Activities"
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
                  {activitiesCount === 1 ? 'Activity' : 'Activities'}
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
                  alt="Agents"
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
                  {agentsCount === 1 ? 'Agent' : 'Agents'}
                </span>
              </span>
            </div>

            {/* Expand/Collapse Button */}
            <button
              className="w-[26px] h-[26px] p-0 rounded-[4px] border hover:bg-[var(--color-bg-muted)] transition-colors flex items-center justify-center"
              style={{ borderColor: phaseStyles.strokeColor }}
              aria-label={isExpanded ? "Collapse phase" : "Expand phase"}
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
        {isExpanded && phase.subPhases && phase.subPhases.length > 0 && (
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
                {phase.subPhases.map((subPhase) => (
                  <SubPhaseCard
                    key={subPhase.id}
                    subPhase={subPhase}
                    phase={phase}
                    phaseIndex={phaseIndex}
                    isTaskFocused={
                      isTaskFocused && focusedSubPhaseId === subPhase.id
                    }
                    focusedStepId={focusedStepId}
                    onStepClick={onStepClick}
                    onSubStepClick={onSubStepClick}
                    onDeleteStep={onDeleteStep}
                    liveStatusByStepId={liveStatusByStepId}
                  />
                ))}
              </div>
            </div>
          </>
        )}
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
          DEPENDENCY VIEW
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
            label="Section"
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
            label="Flow"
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

// =============================================================================
// Main Component
// =============================================================================

const HierarchicalJourneyFlowView: React.FC<
  HierarchicalJourneyFlowViewProps
> = ({
  document,
  journeyTitle,
  onStepClick,
  onSubStepClick,
  onFileExplorerClick,
  onSaveJourney,
  isReadOnly: _isReadOnly = false,
  journeyRunStarted = false,
  chatSessionId,
  projectId,
  onOpenPublishedCode,
}) => {
  const journeyId = useCanvasSessionStore((s) => s.journeyId);
  const getJourneyDraft = useGetJourneyDraft();
  const updateJourneyDraft = useUpdateJourneyDraft();
  const draftStreamHandlers = useDraftStreamStore((s) => s.handlers);
  const storeDocument = useStrategyFlowStore((s) => s.document);
  const [currentDocument, setCurrentDocument] = useState(document);
  const location = useLocation();

  // Sync local state with prop (initial load)
  useEffect(() => {
    setCurrentDocument(document);
  }, [document]);

  // After PUT API stream completes, useUpdateJourneyDraft calls GET /draft and updates useStrategyFlowStore.
  // Subscribe to store changes and refresh the view with the latest draft from server.
  useEffect(() => {
    if (!storeDocument) return;

    // Only sync if document has content (avoid overwriting with empty docs)
    if (storeDocument.phases && storeDocument.phases.length > 0) {
      // Migrate flat store document to hierarchical V3 format for rendering
      const migratedDoc = migrateToV3({
        phases: storeDocument.phases?.map((phase) => ({ ...phase })),
        steps: storeDocument.steps?.map((step) => ({ ...step })),
        edges: storeDocument.edges,
        workflow: storeDocument.workflow,
        execution:
          storeDocument.execution as StrategyFlowDocumentV3["execution"],
        journey_description: storeDocument.journey_description,
      });
      setCurrentDocument(migratedDoc);
    }
  }, [storeDocument]);
  const locationState = (location.state as JourneyLocationState | null) ?? null;
  const isViewTask = locationState?.isViewTask === true;
  const targetStepId =
    typeof locationState?.step_id === "string"
      ? locationState.step_id
      : undefined;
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
  const hasHydratedInitialExpandedPhases = useRef(
    (currentDocument.phases?.length ?? 0) > 0,
  );

  useEffect(() => {
    if (hasHydratedInitialExpandedPhases.current) return;
    if ((currentDocument.phases?.length ?? 0) === 0) return;

    const ids = new Set<string>();
    currentDocument.phases.forEach((phase) => ids.add(phase.id));
    setExpandedPhases(ids);
    hasHydratedInitialExpandedPhases.current = true;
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
  const [activeTab, setActiveTab] = useState("Journey");
  const [isJourneyModeView, setIsJourneyModeView] = useState(false);
  const [showDeliverablesTooltip, setShowDeliverablesTooltip] = useState(false);
  const [flowFitViewRequest, setFlowFitViewRequest] = useState(0);
  const [isFlowCollapsedAll, setIsFlowCollapsedAll] = useState(false);
  const [isPanModeActive, setIsPanModeActive] = useState(false);

  // Zoom state
  const [zoomLevel, setZoomLevel] = useState(100);
  const contentRef = useRef<HTMLDivElement>(null);
  const phaseCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const MIN_ZOOM = 25;
  const MAX_ZOOM = 200;
  const ZOOM_STEP = 10;
  const sectionPanHandlers = useDragToPan(
    contentRef,
    activeTab === "Journey" && !isJourneyModeView && isPanModeActive,
  );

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
    if (contentRef.current) {
      contentRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [isJourneyModeView]);

  const togglePhaseExpand = useCallback((phaseId: string) => {
    setExpandedPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) {
        next.delete(phaseId);
      } else {
        next.add(phaseId);
      }
      return next;
    });
  }, []);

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
        return new Set(currentDocument.phases.map((phase) => phase.id));
      }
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

  // Keep dropdown dependency selection in sync with the actual rendered view
  useEffect(() => {
    if (activeTab !== "Journey" || !isJourneyModeView) {
      setDependencyView("section");
      return;
    }
    setDependencyView("flow");
  }, [activeTab, isJourneyModeView]);

  useEffect(() => {
    if (
      !isViewTask ||
      !focusedPhaseId ||
      activeTab !== "Journey" ||
      isJourneyModeView
    ) {
      return;
    }

    const focusedPhaseCard = phaseCardRefs.current[focusedPhaseId];
    const scrollContainer = contentRef.current;
    if (!focusedPhaseCard || !scrollContainer) {
      return;
    }

    const animationFrameId = window.requestAnimationFrame(() => {
      const containerRect = scrollContainer.getBoundingClientRect();
      const phaseRect = focusedPhaseCard.getBoundingClientRect();
      const isAboveViewport = phaseRect.top < containerRect.top;
      const isBelowViewport = phaseRect.bottom > containerRect.bottom;

      if (!isAboveViewport && !isBelowViewport) {
        return;
      }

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

    const sortedPhases = [...document.phases].sort(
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
          const stepUuid = (step as { stepUuid?: string }).stepUuid;
          const stepStatusFromUuid = stepUuid
            ? statusByUuid.get(stepUuid)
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
              const subStepUuid = (subStep as { stepUuid?: string }).stepUuid;
              const childStatusFromUuid = subStepUuid
                ? statusByUuid.get(subStepUuid)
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

  const handleDeleteStep = useCallback(
    async (
      step: StrategyFlowStep,
      _subPhase: StrategyFlowSubPhase,
      _phase: StrategyFlowPhase,
    ) => {
      if (!journeyId) {
        console.warn(
          "[HierarchicalJourneyFlowView] Missing journeyId for delete draft update",
        );
        return;
      }

      const previousDoc = currentDocument;

      try {
        const flatDraft = await getJourneyDraft(journeyId);
        const nextDraft = buildDraftAfterStepDelete(
          flatDraft as StrategyFlowDocument,
          step.id,
        );
        const nextDoc = migrateToV3({
          phases: nextDraft.phases?.map((draftPhase) => ({ ...draftPhase })),
          steps: nextDraft.steps?.map((draftStep) => ({ ...draftStep })),
          edges: nextDraft.edges,
          workflow: nextDraft.workflow,
          execution: nextDraft.execution as StrategyFlowDocumentV3["execution"],
          journey_description: nextDraft.journey_description,
        });
        setCurrentDocument(nextDoc);

        await updateJourneyDraft(
          journeyId,
          nextDraft as unknown as Record<string, unknown>,
          undefined,
          draftStreamHandlers ?? undefined,
        );
      } catch (err) {
        setCurrentDocument(previousDoc);
        console.warn(
          "[HierarchicalJourneyFlowView] Failed to save journey draft after delete:",
          err,
        );
      }
    },
    [
      journeyId,
      currentDocument,
      getJourneyDraft,
      updateJourneyDraft,
      draftStreamHandlers,
    ],
  );

  if ((currentDocument?.phases?.length ?? 0) === 0) {
    return <JourneyFlowEmptyState />;
  }

  return (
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
                  <span>Show less</span>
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
                  <span>Show more</span>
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

        <div className="flex items-center gap-3">
          <div className="flex items-center border border-[var(--color-border-default)] rounded-lg bg-[var(--color-bg-white)]">
            <AppTooltip content="Project Settings">
              <button
                className="p-2.5 hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors rounded-l-lg"
                onClick={() => onFileExplorerClick?.()}
              >
                <img
                  src={img("file-explorer-journey.svg")}
                  alt="Project Settings"
                  className="w-5 h-5"
                />
              </button>
            </AppTooltip>

            <div className="w-px h-6 bg-[var(--color-border-default)]" />

            <AppTooltip content="Save">
              <button
                className="p-2.5 hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors"
                onClick={() => onSaveJourney?.()}
              >
                <img
                  src={img("journey-save.svg")}
                  alt="Save"
                  className="w-5 h-5"
                />
              </button>
            </AppTooltip>

            <div className="w-px h-6 bg-[var(--color-border-default)]" />

            <AppTooltip content="More Options">
              <button className="p-2.5 hover:bg-[var(--color-bg-subtle)] hover:font-bold transition-colors rounded-r-lg">
                <img
                  src={img("journey-vertical.svg")}
                  alt=""
                  className="w-5 h-5"
                />
              </button>
            </AppTooltip>
          </div>
        </div>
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
            {["Journey", "Deliverables"].map((tab) => {
              const isDisabled = tab === "Deliverables" && !journeyRunStarted;
              return (
                <div key={tab} className="relative group">
                  <button
                    aria-disabled={isDisabled}
                    onMouseEnter={() => {
                      if (isDisabled && tab === "Deliverables")
                        setShowDeliverablesTooltip(true);
                    }}
                    onMouseLeave={() => {
                      if (tab === "Deliverables")
                        setShowDeliverablesTooltip(false);
                    }}
                    onFocus={() => {
                      if (isDisabled && tab === "Deliverables")
                        setShowDeliverablesTooltip(true);
                    }}
                    onBlur={() => {
                      if (tab === "Deliverables")
                        setShowDeliverablesTooltip(false);
                    }}
                    onClick={() => {
                      if (isDisabled) {
                        if (tab === "Deliverables")
                          setShowDeliverablesTooltip(true);
                        return;
                      }
                      setShowDeliverablesTooltip(false);
                      setActiveTab(tab);
                      if (tab !== "Journey") {
                        setIsJourneyModeView(false);
                      }
                    }}
                    className={`relative py-4 text-base transition-colors ${
                      isDisabled
                        ? "font-normal text-[var(--color-text-muted)] opacity-40 cursor-not-allowed"
                        : activeTab === tab
                          ? "font-bold text-[var(--color-text-default)]"
                          : "font-normal text-[var(--color-text-muted)] hover:text-[var(--color-text-default)]"
                    }`}
                  >
                    {tab}
                    {activeTab === tab && !isDisabled && (
                      <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[var(--color-primary)] rounded-t-sm" />
                    )}
                  </button>
                  {isDisabled && tab === "Deliverables" && (
                    <div
                      className={`journey-flow-deliverables-tooltip app-uniform-tooltip app-uniform-tooltip--nowrap ${showDeliverablesTooltip ? "block" : "hidden"} group-hover:block`}
                    >
                      Deliverables will be available after journey execution
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Collapse / Expand All toggle — shown on Journey section and flow views */}
          {activeTab === "Journey" && (
            <div className="flex items-center gap-2 py-2">
              <button
                className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text-default)] transition-colors"
                onClick={handleToggleAll}
              >
                {isAllCollapsed ? "Expand all" : "Collapse all"}
              </button>
              <button
                className="w-8 h-8 flex items-center justify-center rounded-[6px] border border-[var(--color-border-default)] hover:bg-[var(--color-bg-subtle)] transition-colors"
                title={
                  isAllCollapsed ? "Expand all phases" : "Collapse all phases"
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
      {activeTab === "Deliverables" && journeyRunStarted && (
        <div className="flex-1 overflow-hidden relative">
          <FullScreenMarkdownPreview
            chatSessionId={chatSessionId}
            projectId={projectId}
            onOpenPublishedCode={onOpenPublishedCode}
            onClose={() => setActiveTab("Journey")}
          />
        </div>
      )}

      {/* Phases List - with zoom transform and dot background */}
      {activeTab === "Journey" && isJourneyModeView ? (
        <HierarchicalJourneyFlowMode
          document={currentDocument}
          onStepClick={onStepClick}
          onSubStepClick={onSubStepClick}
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
        />
      ) : activeTab === "Journey" ? (
        <div
          ref={contentRef}
          className="flex-1 overflow-auto relative journey-dotted-surface"
          style={{
            scrollbarWidth: "thin",
          }}
        >
          <div
            className="space-y-4 origin-top-left transition-transform duration-200 p-6"
            style={{
              transform: `scale(${zoomLevel / 100})`,
              transformOrigin: "top left",
              width: `${10000 / zoomLevel}%`,
            }}
          >
            {currentDocument.phases.map((phase, index) => (
              <PhaseCard
                key={phase.id}
                phase={phase}
                phaseIndex={index}
                isExpanded={expandedPhases.has(phase.id)}
                isTaskFocused={isViewTask && focusedPhaseId === phase.id}
                focusedSubPhaseId={focusedSubPhaseId}
                containerRef={(node) => {
                  phaseCardRefs.current[phase.id] = node;
                }}
                focusedStepId={focusedStepId}
                onToggleExpand={() => togglePhaseExpand(phase.id)}
                onStepClick={onStepClick}
                onSubStepClick={onSubStepClick}
                onDeleteStep={handleDeleteStep}
                liveStatusByStepId={liveStatusByStepId}
              />
            ))}
          </div>
          {isPanModeActive && (
            <div
              aria-hidden="true"
              className={`absolute inset-0 z-[5] ${sectionPanHandlers.isDragging ? "cursor-grabbing" : "cursor-grab"}`}
              {...sectionPanHandlers.overlayProps}
            />
          )}
        </div>
      ) : null}

      {/* Bottom Toolbar - Zoom Controls */}
      {activeTab === "Journey" && (
        <>
          <div className="journey-bottom-gradient absolute bottom-0 left-0 right-0 pointer-events-none h-[133px] rounded-[8px]" />
          <div className="absolute bottom-2 left-2 flex items-center gap-2 z-10">
            {/* Zoom and Pan Controls Group */}
            <div className="flex items-center bg-[var(--color-bg-default)] border border-[var(--color-border-default)] rounded-lg">
              <AppTooltip content="Zoom Out">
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

              <AppTooltip content="Zoom In">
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

              <AppTooltip content="Fit to View">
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

              <AppTooltip content="Pan">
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

              <AppTooltip content="View Options">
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

              <AppTooltip content="Refresh">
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
                setActiveTab("Journey");
                setIsJourneyModeView(true);
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default HierarchicalJourneyFlowView;
