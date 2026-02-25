/**
 * Converts journey-flow.json document to React Flow nodes and edges.
 * Layout: horizontal linear flow (top-level steps only, left to right).
 */

import type { Edge, Node } from '@xyflow/react';

import type { StrategyFlowDocument, StrategyFlowPhase, StrategyFlowStep } from './journeyFlowTypes';
import { getStepDisplayTitle } from './journeyFlowTypes';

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

/** Compute phase node position and size. */
export function computePhaseLayout(
  phases: StrategyFlowPhase[],
  stepsByPhase: Map<string, { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[]>
): Map<string, { x: number; y: number; width: number; height: number }> {
  const layout = new Map<string, { x: number; y: number; width: number; height: number }>();
  const sorted = [...phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  const PHASE_PADDING_BOTTOM = 56;
  sorted.forEach((phase, colIndex) => {
    const rows = stepsByPhase.get(phase.id) ?? [];
    const rowCount = rows.length;
    // Include all nested steps in row count so sub-levels (e.g. under step-11) are visible
    const height = STEP_FIRST_ROW_OFFSET + rowCount * STEP_ROW_HEIGHT + PHASE_PADDING_BOTTOM;
    layout.set(phase.id, {
      x: colIndex * (PHASE_COLUMN_WIDTH + PHASE_COLUMN_GAP),
      y: 0,
      width: PHASE_COLUMN_WIDTH,
      height,
    });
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
      if (step.parentStepId === null) topLevelSteps.push(step);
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

/** Build React Flow nodes and edges: horizontal linear flow (top-level steps only, no phase containers). */
export function strategyFlowToReactFlow(
  doc: StrategyFlowDocument,
  options?: StrategyFlowToReactFlowOptions
): {
  nodes: Node[];
  edges: Edge[];
} {
  const nodes: Node[] = [];
  const completedStepKeys = options?.completedStepKeys;
  const startedStepKey = options?.startedStepKey ?? null;

  // Special case: if journey is initializing (ConversationTitle detected), show only Start node
  // if (isJourneyInitializing(doc)) {
  //   nodes.push({
  //     id: START_NODE_ID,
  //     type: 'startNode',
  //     position: { x: 0, y: 0 },
  //     data: { type: 'startNode' },
  //     style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
  //     measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
  //     draggable: false,
  //   });
  //   return { nodes, edges: [] };
  // }

  const topLevelSteps = getTopLevelStepsInOrder(doc);
  const phaseIdToColor = new Map<string, string>();
  doc.phases.forEach((p) => {
    if (p.color) phaseIdToColor.set(p.id, p.color);
  });

  const green = '#4ab8b3';
  let slotIndex = 0;

  // Start and Finish only when we have steps; otherwise load step nodes only
  if (topLevelSteps.length > 0) {
    // 1. Start node (prefix of steps) – 63×70; vertical position via CSS top (aligns with edge line)
    nodes.push({
      id: START_NODE_ID,
      type: 'startNode',
      position: { x: slotIndex * LINEAR_SLOT_WIDTH, y: 0 },
      data: { type: 'startNode' },
      style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      draggable: false,
    });
    slotIndex += 1;
  }

  // 2. Step nodes in a single row (no parent) – ensure title is set for display (mapping from Step Name, step_name, name, etc.)
  topLevelSteps.forEach((step, index) => {
    const phaseColor = phaseIdToColor.get(step.phaseId) ?? green;
    const displayTitle = getStepDisplayTitle(step);
    const stepKey = `step-${index + 1}`;
    const isCompleted = completedStepKeys?.has(stepKey) ?? false;
    const isCurrentStep = startedStepKey !== null && startedStepKey === stepKey;
    nodes.push({
      id: step.id,
      type: 'stepNode',
      position: { x: slotIndex * LINEAR_SLOT_WIDTH, y: 0 },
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
    slotIndex += 1;
  });

  if (topLevelSteps.length > 0) {
    // 3. Finish node (postfix of steps) – 63×70; vertical position via CSS top (aligns with edge line)
    nodes.push({
      id: FINISH_NODE_ID,
      type: 'finishNode',
      position: { x: slotIndex * LINEAR_SLOT_WIDTH, y: 0 },
      data: { type: 'finishNode' },
      style: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      measured: { width: START_FINISH_NODE_WIDTH, height: START_FINISH_NODE_HEIGHT },
      draggable: false,
    });
  }

  // Edges: Start → first step, step → step, last step → Finish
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
