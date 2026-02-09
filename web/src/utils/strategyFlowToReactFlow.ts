/**
 * Converts strategy-flow.json document to React Flow nodes and edges.
 * Layout: phases as columns (group nodes), steps as child nodes with vertical stacking.
 */

import type { Node, Edge } from '@xyflow/react';

import type {
  StrategyFlowDocument,
  StrategyFlowPhase,
  StrategyFlowStep,
} from './strategyFlowTypes';

/** Layout constants matching Figma (phase columns, step rows). */
export const PHASE_COLUMN_WIDTH = 320;
/** Horizontal gap between phase columns (space from end of one phase to start of next). */
export const PHASE_COLUMN_GAP = 40;
export const STEP_ROW_HEIGHT = 72;
export const PHASE_HEADER_HEIGHT = 56;
/** Y position of the first step row (phase header height + gap so steps don't overlap header). */
export const STEP_FIRST_ROW_OFFSET = 88;
export const STEP_X_OFFSET = 16;
export const NEST_INDENT = 24;

/** Node data for React Flow; extends Record so it satisfies Node['data']. */
export type PhaseNodeData = StrategyFlowPhase & { type: 'phaseNode' } & Record<string, unknown>;
export type StepNodeData = StrategyFlowStep & { type: 'stepNode'; phaseColor?: string };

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

/** Build React Flow nodes and edges from a strategy-flow document. */
export function strategyFlowToReactFlow(doc: StrategyFlowDocument): {
  nodes: Node[];
  edges: Edge[];
} {
  const nodes: Node[] = [];

  // Steps per phase in display order with row/indent
  const stepsByPhase = new Map<
    string,
    { step: StrategyFlowStep; rowIndex: number; indentLevel: number }[]
  >();
  doc.phases.forEach((phase) => {
    const ordered = getOrderedStepsWithLayout(doc.steps, phase.id);
    stepsByPhase.set(phase.id, ordered);
  });

  const phaseLayout = computePhaseLayout(doc.phases, stepsByPhase);

  // Phase nodes (group/parent)
  const sortedPhases = [...doc.phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  sortedPhases.forEach((phase) => {
    const layout = phaseLayout.get(phase.id);
    if (!layout) return;
    nodes.push({
      id: phase.id,
      type: 'phaseNode',
      position: { x: layout.x, y: layout.y },
      data: { ...phase, type: 'phaseNode' },
      style: {
        width: layout.width,
        height: layout.height,
        minHeight: layout.height,
      },
      className: 'strategy-flow-phase-wrapper',
      draggable: false,
    });
  });

  // Step nodes (children of phase; no extent so they can be dragged across phases)
  doc.phases.forEach((phase) => {
    const ordered = stepsByPhase.get(phase.id) ?? [];
    const color = phase.color ?? '#6b7280';
    ordered.forEach(({ step, rowIndex, indentLevel }) => {
      const x = STEP_X_OFFSET + indentLevel * NEST_INDENT;
      const y = STEP_FIRST_ROW_OFFSET + rowIndex * STEP_ROW_HEIGHT;
      nodes.push({
        id: step.id,
        type: 'stepNode',
        parentId: phase.id,
        position: { x, y },
        data: { ...step, type: 'stepNode', phaseColor: color },
        draggable: true,
      });
    });
  });

  // Single chain: only top-level steps in order (step-1 → step-2 → step-3 → … → step-N), no edges to/from nested steps
  const sortedPhasesForEdges = [...doc.phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  const topLevelSteps: StrategyFlowStep[] = [];
  sortedPhasesForEdges.forEach((phase) => {
    const ordered = stepsByPhase.get(phase.id) ?? [];
    ordered.forEach(({ step }) => {
      if (step.parentStepId === null) topLevelSteps.push(step);
    });
  });
  // Global sequence: use order so steps 1..N flow correctly across phases (stepIndex is per-phase)
  topLevelSteps.sort((a, b) => a.order - b.order);

  const phaseIdToColor = new Map<string, string>();
  doc.phases.forEach((p) => {
    if (p.color) phaseIdToColor.set(p.id, p.color);
  });

  const seen = new Set<string>();
  const edges: Edge[] = [];
  for (let i = 0; i < topLevelSteps.length - 1; i++) {
    const srcStep = topLevelSteps[i];
    const tgt = topLevelSteps[i + 1].id;
    const src = srcStep.id;
    const key = `${src}->${tgt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const phaseColor = phaseIdToColor.get(srcStep.phaseId) ?? '#9ca3af';
    const markerId = `strategy-flow-arrow-${srcStep.phaseId}`;
    edges.push({
      id: `e-${src}-${tgt}`,
      source: src,
      target: tgt,
      type: 'singleLine',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      data: { phaseColor },
      style: { stroke: phaseColor },
      markerEnd: `url(#${markerId})`,
    });
  }

  return { nodes, edges };
}
