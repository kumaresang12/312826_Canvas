/**
 * Converts strategy-flow.json document to React Flow nodes and edges.
 * Layout: horizontal linear flow (top-level steps only, left to right).
 */

import type { Node, Edge } from '@xyflow/react';

import type {
  StrategyFlowDocument,
  StrategyFlowPhase,
  StrategyFlowStep,
} from './strategyFlowTypes';

/** Layout constants for horizontal linear flow (design: single row of steps). */
export const LINEAR_STEP_WIDTH = 160;
export const LINEAR_STEP_BOX_HEIGHT = 80;
/** Total step node height (box + label below). */
export const LINEAR_STEP_HEIGHT = 128;
/** Gap between step nodes. */
export const LINEAR_GAP = 24;
/** Total width of one step slot (node + gap). */
export const LINEAR_SLOT_WIDTH = LINEAR_STEP_WIDTH + LINEAR_GAP;
/** Add-step button node id (rendered after last step). */
export const ADD_STEP_NODE_ID = 'strategy-flow-add-step';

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
};
export type AddStepNodeData = { type: 'addStepNode'; onAddStepAtEnd?: () => void };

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

/** Top-level steps in global order for linear flow. */
function getTopLevelStepsInOrder(doc: StrategyFlowDocument): StrategyFlowStep[] {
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

/** Build React Flow nodes and edges: horizontal linear flow (top-level steps only, no phase containers). */
export function strategyFlowToReactFlow(doc: StrategyFlowDocument): {
  nodes: Node[];
  edges: Edge[];
} {
  const nodes: Node[] = [];
  const topLevelSteps = getTopLevelStepsInOrder(doc);
  const phaseIdToColor = new Map<string, string>();
  doc.phases.forEach((p) => {
    if (p.color) phaseIdToColor.set(p.id, p.color);
  });

  const green = '#4ab8b3';

  // Step nodes in a single row (no parent)
  topLevelSteps.forEach((step, index) => {
    const phaseColor = phaseIdToColor.get(step.phaseId) ?? green;
    nodes.push({
      id: step.id,
      type: 'stepNode',
      position: { x: index * LINEAR_SLOT_WIDTH, y: 0 },
      data: {
        ...step,
        type: 'stepNode',
        phaseColor,
        isFirst: index === 0,
        linearIndex: index,
      },
      style: { width: LINEAR_STEP_WIDTH, height: LINEAR_STEP_HEIGHT },
      draggable: true,
    });
  });

  // Add-step button node to the right of the last step (vertically centered with steps)
  const addStepY = (LINEAR_STEP_HEIGHT - 48) / 2;
  nodes.push({
    id: ADD_STEP_NODE_ID,
    type: 'addStepNode',
    position: { x: topLevelSteps.length * LINEAR_SLOT_WIDTH, y: addStepY },
    data: { type: 'addStepNode' },
    draggable: false,
  });

  // Edges: straight horizontal chain (source right → target left), green with no arrow
  const edges: Edge[] = [];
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
      data: { phaseColor: green },
      style: { stroke: green },
    });
  }

  return { nodes, edges };
}
