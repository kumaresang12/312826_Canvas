/**
 * Converts journey-flow.json document to React Flow nodes and edges.
 * Layout: horizontal linear flow (top-level steps only, left to right).
 */

import type { Edge, Node } from '@xyflow/react';

import type { StrategyFlowDocument, StrategyFlowPhase, StrategyFlowStep } from './journeyFlowTypes';
import { getStepDisplayTitle, isJourneyInitializing } from './journeyFlowTypes';

/** Layout constants for horizontal linear flow (design: single row of steps). */
export const LINEAR_STEP_WIDTH = 100;
export const LINEAR_STEP_BOX_HEIGHT = 50;
/** Total step node height (box + label below). */
export const LINEAR_STEP_HEIGHT = 100;
/** Gap between step nodes. */
export const LINEAR_GAP = 50;
/** Total width of one step slot (node + gap). */
export const LINEAR_SLOT_WIDTH = LINEAR_STEP_WIDTH + LINEAR_GAP;
/** Start/Finish node dimensions (width 63, height 70). */
export const START_FINISH_NODE_WIDTH = 63;
export const START_FINISH_NODE_HEIGHT = 70;
/** Y position (flow coords) for all horizontal edges – center of step row (nodes at y=0, step height 90). */
export const LINEAR_EDGE_Y = LINEAR_STEP_HEIGHT / 2;
/** Top offset for Start/Finish nodes so their vertical center aligns with LINEAR_EDGE_Y (edge connection point). */
export const START_FINISH_NODE_TOP = LINEAR_EDGE_Y - START_FINISH_NODE_HEIGHT / 2;
/** Start node id (rendered before first step). */
export const START_NODE_ID = 'journey-flow-start';
/** Finish node id (rendered after last step). */
export const FINISH_NODE_ID = 'journey-flow-finish';

/** Legacy layout constants (phase columns, step rows) – kept for getOrderedStepsWithLayout. */
export const PHASE_COLUMN_WIDTH = 320;
export const PHASE_COLUMN_GAP = 40;
export const STEP_ROW_HEIGHT = 72;
export const PHASE_HEADER_HEIGHT = 56;
export const STEP_FIRST_ROW_OFFSET = 88;
export const STEP_X_OFFSET = 16;
/** Horizontal padding on both sides of the step row so steps are centered with equal left/right space. */
export const PHASE_STEP_PADDING_X = 40;
export const NEST_INDENT = 24;

/** Node data for React Flow; extends Record so it satisfies Node['data']. */
export type PhaseNodeData = StrategyFlowPhase & { type: 'phaseNode' } & Record<string, unknown>;
export type StepNodeData = StrategyFlowStep & {
  type: 'stepNode';
  phaseColor?: string;
  /** True for the first step in the linear flow (D-shape). */
  isFirst?: boolean;
  /** Order index in linear flow (for icon selection). */
  linearIndex?: number;
  /** True when this step has received a completion event (show green tick badge on journey). */
  isCompleted?: boolean;
  /** True when this step last received Step: N_started / in_progress (show orange badge on journey). */
  isCurrentStep?: boolean;
};
export type AddStepNodeData = { type: 'addStepNode'; onAddStepAtEnd?: () => void };
export type StartNodeData = { type: 'startNode' };
export type FinishNodeData = { type: 'finishNode' };

/** Flatten steps in display order (top-level first, then children in tree order) with row index and indent. */
export function getOrderedStepsWithLayout(
  steps: StrategyFlowStep[],
  phaseId: string
): { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[] {
  const byPhase = steps.filter((s) => s.phaseId === phaseId);
  const byParent = new Map<string | null, StrategyFlowStep[]>();
  byPhase.forEach((s) => {
    const key = s.parentStepId ?? null;
    if (!byParent.has(key)) byParent.set(key, []);
    const parentList = byParent.get(key);
    if (parentList) {
      parentList.push(s);
    }
  });
  byParent.forEach((list) =>
    list.sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order))
  );

  const result: { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[] = [];
  let row = 0;

  function walk(parentId: string | null, indent: number) {
    const children = byParent.get(parentId) ?? [];
    children.forEach((step) => {
      result.push({ step, rowIndex: row, indentLevel: indent });
      row += 1;
      walk(step.id, indent + 1);
    });
  }

  walk(null, 0);
  return result;
}

/** Minimum phase dimensions (design). */
export const PHASE_MIN_WIDTH = 405;
export const PHASE_MIN_HEIGHT = 540;
const PHASE_PADDING_BOTTOM = 56;

/**
 * Compute phase position and size. Min width 405px, min height 540px; can grow with step count.
 */
export function computePhaseLayout(
  phases: StrategyFlowPhase[],
  stepsByPhase: Map<string, { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[]>,
  slotCountByPhase?: Map<string, number>
): Map<string, { x: number; y: number; width: number; height: number }> {
  const layout = new Map<string, { x: number; y: number; width: number; height: number }>();
  const sorted = [...phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  let x = 0;
  sorted.forEach((phase, phaseIdx) => {
    const rows = stepsByPhase.get(phase.id) ?? [];
    const rowCount = rows.length;
    const contentHeight = STEP_FIRST_ROW_OFFSET + rowCount * STEP_ROW_HEIGHT + PHASE_PADDING_BOTTOM;
    const height = Math.max(PHASE_MIN_HEIGHT, contentHeight);
    const slotCount = slotCountByPhase?.get(phase.id) ?? 0;
    const isFirst = phaseIdx === 0;
    const isLast = phaseIdx === sorted.length - 1;
    const stepCount = slotCount - (isFirst && slotCount > 0 ? 1 : 0) - (isLast && slotCount > 0 ? 1 : 0);
    // Row width so every edge has same length (LINEAR_GAP): node widths + (slotCount - 1) gaps
    const stepRowVisualWidth =
      slotCount > 0
        ? (isFirst ? START_FINISH_NODE_WIDTH : 0) +
          stepCount * LINEAR_STEP_WIDTH +
          (isLast ? START_FINISH_NODE_WIDTH : 0) +
          (slotCount - 1) * LINEAR_GAP
        : 0;
    const contentWidth =
      stepRowVisualWidth > 0 ? 2 * PHASE_STEP_PADDING_X + stepRowVisualWidth : PHASE_COLUMN_WIDTH;
    const width = Math.max(PHASE_MIN_WIDTH, contentWidth);
    layout.set(phase.id, { x, y: 0, width, height });
    x += width + PHASE_COLUMN_GAP;
  });
  return layout;
}

/** Top-level steps in global order for linear flow. When phases is empty, all steps are top-level sorted by order. */
function getTopLevelStepsInOrder(doc: StrategyFlowDocument): StrategyFlowStep[] {
  if (doc.phases.length === 0) {
    const top = doc.steps.filter((s) => s.parentStepId == null || s.parentStepId === '');
    top.sort((a, b) => a.order - b.order);
    return top;
  }
  const stepsByPhase = new Map<
    string,
    { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[]
  >();
  doc.phases.forEach((phase) => {
    const ordered = getOrderedStepsWithLayout(doc.steps, phase.id);
    stepsByPhase.set(phase.id, ordered);
  });
  const sortedPhases = [...doc.phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  const topLevelSteps: StrategyFlowStep[] = [];
  sortedPhases.forEach((phase) => {
    const ordered = stepsByPhase.get(phase.id) ?? [];
    ordered.forEach(({ step }) => {
      if (step.parentStepId == null || step.parentStepId === '') topLevelSteps.push(step);
    });
  });
  topLevelSteps.sort((a, b) => a.order - b.order);
  return topLevelSteps;
}

export interface StrategyFlowToReactFlowOptions {
  /** Step keys that have received completion events (e.g. Set of "step-1", "step-2"). */
  completedStepKeys?: Set<string>;
  /** Step key that last received Step: N_started / in_progress (e.g. "step-1") – show orange badge on that step. */
  startedStepKey?: string | null;
}

/** Default accent colors for phases when API/document does not provide one (used for dot and column background tint). */
const DEFAULT_PHASE_COLORS = ['#4ab8b3', '#f59e0b', '#8b5cf6', '#ec4899'];

/** Phase background for view layer (no React Flow node – so edges can sit between phase and steps). */
export interface PhaseBackgroundItem {
  id: string;
  /** Display name for phase (phaseName from phase object). */
  phaseName?: string;
  title: string;
  order: number;
  phaseIndex: number;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Build React Flow nodes and edges when document has phases. Phase backgrounds are returned for a separate layer so edges are visible between step nodes. */
function strategyFlowToReactFlowWithPhases(
  doc: StrategyFlowDocument,
  topLevelSteps: StrategyFlowStep[],
  phaseIdToColor: Map<string, string>,
  options?: StrategyFlowToReactFlowOptions
): { nodes: Node[]; edges: Edge[]; phaseBackgrounds: PhaseBackgroundItem[] } {
  const green = '#4ab8b3';
  const completedStepKeys = options?.completedStepKeys;
  const startedStepKey = options?.startedStepKey ?? null;

  const stepsByPhase = new Map<
    string,
    { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[]
  >();
  doc.phases.forEach((phase) => {
    stepsByPhase.set(phase.id, getOrderedStepsWithLayout(doc.steps, phase.id));
  });
  const sortedPhases = [...doc.phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );

  // Slot count per phase (Start + steps + Finish) so phase width can fit all nodes and edges
  const slotCountByPhase = new Map<string, number>();
  sortedPhases.forEach((phase, phaseIdx) => {
    const phaseSteps = (stepsByPhase.get(phase.id) ?? [])
      .filter(({ step }) => step.parentStepId == null || step.parentStepId === '')
      .sort((a, b) => (a.step.order ?? 0) - (b.step.order ?? 0));
    const isFirst = phaseIdx === 0;
    const isLast = phaseIdx === sortedPhases.length - 1;
    let slots = phaseSteps.length;
    if (isFirst && topLevelSteps.length > 0) slots += 1;
    if (isLast && topLevelSteps.length > 0) slots += 1;
    slotCountByPhase.set(phase.id, slots);
  });

  const phaseLayout = computePhaseLayout(doc.phases, stepsByPhase, slotCountByPhase);
  const phaseBackgrounds: PhaseBackgroundItem[] = sortedPhases.map((phase, phaseIdx) => {
    const layout = phaseLayout.get(phase.id);
    if (!layout) throw new Error(`Missing layout for phase ${phase.id}`);
    const color = phase.color ?? DEFAULT_PHASE_COLORS[phaseIdx % DEFAULT_PHASE_COLORS.length];
    return {
      id: phase.id,
      phaseName: phase.phaseName ?? phase.title,
      title: phase.title,
      order: phase.order,
      phaseIndex: phase.phaseIndex ?? phase.order,
      color,
      x: layout.x,
      y: layout.y,
      width: layout.width,
      height: layout.height,
    };
  });

  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const edgeData = { phaseColor: green, connectionLineY: LINEAR_EDGE_Y };

  // Global step index for completed/started badges (step-1, step-2, ...)
  let globalStepIndex = 0;

  sortedPhases.forEach((phase, phaseIdx) => {
    const layout = phaseLayout.get(phase.id);
    if (!layout) return;

    const phaseSteps = (stepsByPhase.get(phase.id) ?? [])
      .filter(({ step }) => step.parentStepId == null || step.parentStepId === '')
      .sort((a, b) => (a.step.order ?? 0) - (b.step.order ?? 0));

    const isFirstPhase = phaseIdx === 0;
    const isLastPhase = phaseIdx === sortedPhases.length - 1;

    const phaseColor = phase.color ?? DEFAULT_PHASE_COLORS[phaseIdx % DEFAULT_PHASE_COLORS.length];

    const slotCount = slotCountByPhase.get(phase.id) ?? 0;
    const stepCount = phaseSteps.length;
    // Row width so every connecting edge has same length (LINEAR_GAP between node boundaries)
    const stepRowVisualWidth =
      slotCount > 0
        ? (isFirstPhase ? START_FINISH_NODE_WIDTH : 0) +
          stepCount * LINEAR_STEP_WIDTH +
          (isLastPhase ? START_FINISH_NODE_WIDTH : 0) +
          (slotCount - 1) * LINEAR_GAP
        : 0;
    const centerOffsetX = Math.max(0, (layout.width - stepRowVisualWidth) / 2);

    // Step row vertically centered inside the phase column
    const stepRowCenterY = layout.y + layout.height / 2;
    const stepRowTop = stepRowCenterY - LINEAR_STEP_HEIGHT / 2;
    const startFinishTop = stepRowCenterY - START_FINISH_NODE_HEIGHT / 2;

    // Position nodes so gap from source right to target left is always LINEAR_GAP (equal edge length)
    let currentX = layout.x + centerOffsetX;
    const stepPhaseColor = phaseIdToColor.get(phase.id) ?? phaseColor ?? green;

    // Start node (first phase only)
    if (isFirstPhase && topLevelSteps.length > 0) {
      nodes.push({
        id: START_NODE_ID,
        type: 'startNode',
        position: { x: currentX, y: startFinishTop },
        data: { type: 'startNode' },
        style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
        measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
        draggable: false,
      });
      currentX += START_FINISH_NODE_WIDTH + LINEAR_GAP;
    }

    // Step nodes
    phaseSteps.forEach(({ step }) => {
      globalStepIndex += 1;
      const stepKey = `step-${globalStepIndex}`;
      const isCompleted = completedStepKeys?.has(stepKey) ?? false;
      const isCurrentStep = startedStepKey !== null && startedStepKey === stepKey;
      const displayTitle = getStepDisplayTitle(step);
      const isFirstInFlow = globalStepIndex === 1;

      nodes.push({
        id: step.id,
        type: 'stepNode',
        position: { x: currentX, y: stepRowTop },
        data: {
          ...step,
          title: displayTitle,
          type: 'stepNode',
          phaseColor: stepPhaseColor,
          isFirst: isFirstInFlow,
          linearIndex: globalStepIndex - 1,
          isCompleted,
          isCurrentStep,
        },
        style: { width: LINEAR_STEP_WIDTH, height: LINEAR_STEP_HEIGHT },
        draggable: false,
      });
      currentX += LINEAR_STEP_WIDTH + LINEAR_GAP;
    });

    // Finish node (last phase only)
    if (isLastPhase && topLevelSteps.length > 0) {
      nodes.push({
        id: FINISH_NODE_ID,
        type: 'finishNode',
        position: { x: currentX, y: startFinishTop },
        data: { type: 'finishNode' },
        style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
        measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
        draggable: false,
      });
    }
  });

  // Edges: Start → first step, step → step, last step → Finish (same as linear)
  if (topLevelSteps.length > 0) {
    edges.push({
      id: `e-${START_NODE_ID}-${topLevelSteps[0].id}`,
      source: START_NODE_ID,
      target: topLevelSteps[0].id,
      type: 'singleLine',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: edgeData,
      style: { stroke: green },
    });
  }
  for (let i = 0; i < topLevelSteps.length - 1; i++) {
    const src = topLevelSteps[i].id;
    const tgt = topLevelSteps[i + 1].id;
    edges.push({
      id: `e-${src}-${tgt}`,
      source: src,
      target: tgt,
      type: 'singleLine',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: edgeData,
      style: { stroke: green },
    });
  }
  if (topLevelSteps.length > 0) {
    const lastId = topLevelSteps[topLevelSteps.length - 1].id;
    edges.push({
      id: `e-${lastId}-${FINISH_NODE_ID}`,
      source: lastId,
      target: FINISH_NODE_ID,
      type: 'singleLine',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: edgeData,
      style: { stroke: green },
    });
  }

  return { nodes, edges, phaseBackgrounds };
}

export interface StrategyFlowToReactFlowResult {
  nodes: Node[];
  edges: Edge[];
  phaseBackgrounds?: PhaseBackgroundItem[];
}

/** Build React Flow nodes and edges: horizontal linear flow (no phases) or step nodes + edges with phase backgrounds for a separate layer. */
export function strategyFlowToReactFlow(
  doc: StrategyFlowDocument,
  options?: StrategyFlowToReactFlowOptions
): StrategyFlowToReactFlowResult {
  const nodes: Node[] = [];
  const completedStepKeys = options?.completedStepKeys;
  const startedStepKey = options?.startedStepKey ?? null;

  // Special case: if journey is initializing (ConversationTitle detected), show only Start node
  if (isJourneyInitializing(doc)) {
    nodes.push({
      id: START_NODE_ID,
      type: 'startNode',
      position: { x: 0, y: 0 },
      data: { type: 'startNode' },
      style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      draggable: false,
    });
    return { nodes, edges: [] };
  }

  const topLevelSteps = getTopLevelStepsInOrder(doc);
  const phaseIdToColor = new Map<string, string>();
  doc.phases.forEach((p) => {
    if (p.color) phaseIdToColor.set(p.id, p.color);
  });

  const green = '#4ab8b3';

  // When document has phases, render phase containers with steps inside
  if (doc.phases.length > 0) {
    return strategyFlowToReactFlowWithPhases(doc, topLevelSteps, phaseIdToColor, options);
  }

  // Linear flow: single row, no phase containers; same gap (LINEAR_GAP) between every pair for equal edge length
  let currentX = 0;

  if (topLevelSteps.length > 0) {
    nodes.push({
      id: START_NODE_ID,
      type: 'startNode',
      position: { x: currentX, y: 0 },
      data: { type: 'startNode' },
      style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      draggable: false,
    });
    currentX += START_FINISH_NODE_WIDTH + LINEAR_GAP;
  }

  topLevelSteps.forEach((step, index) => {
    const phaseColor = phaseIdToColor.get(step.phaseId) ?? green;
    const displayTitle = getStepDisplayTitle(step);
    const stepKey = `step-${index + 1}`;
    const isCompleted = completedStepKeys?.has(stepKey) ?? false;
    const isCurrentStep = startedStepKey !== null && startedStepKey === stepKey;
    nodes.push({
      id: step.id,
      type: 'stepNode',
      position: { x: currentX, y: 0 },
      data: {
        ...step,
        title: displayTitle,
        type: 'stepNode',
        phaseColor,
        isFirst: index === 0,
        linearIndex: index,
        isCompleted,
        isCurrentStep,
      },
      style: { width: LINEAR_STEP_WIDTH, height: LINEAR_STEP_HEIGHT },
      draggable: false,
    });
    currentX += LINEAR_STEP_WIDTH + LINEAR_GAP;
  });

  if (topLevelSteps.length > 0) {
    nodes.push({
      id: FINISH_NODE_ID,
      type: 'finishNode',
      position: { x: currentX, y: 0 },
      data: { type: 'finishNode' },
      style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      draggable: false,
    });
  }

  const edges: Edge[] = [];
  const edgeData = { phaseColor: green, connectionLineY: LINEAR_EDGE_Y };
  if (topLevelSteps.length > 0) {
    edges.push({
      id: `e-${START_NODE_ID}-${topLevelSteps[0].id}`,
      source: START_NODE_ID,
      target: topLevelSteps[0].id,
      type: 'singleLine',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: edgeData,
      style: { stroke: green },
    });
  }
  for (let i = 0; i < topLevelSteps.length - 1; i++) {
    const src = topLevelSteps[i].id;
    const tgt = topLevelSteps[i + 1].id;
    edges.push({
      id: `e-${src}-${tgt}`,
      source: src,
      target: tgt,
      type: 'singleLine',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: edgeData,
      style: { stroke: green },
    });
  }
  if (topLevelSteps.length > 0) {
    const lastId = topLevelSteps[topLevelSteps.length - 1].id;
    edges.push({
      id: `e-${lastId}-${FINISH_NODE_ID}`,
      source: lastId,
      target: FINISH_NODE_ID,
      type: 'singleLine',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: edgeData,
      style: { stroke: green },
    });
  }

  return { nodes, edges };
}
