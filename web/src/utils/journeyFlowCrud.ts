/**
 * CRUD helpers for journey-flow.json.
 * Insert at specific location, remove, reorder — each returns a validated document.
 */
import type {
  InsertStepPayload,
  StrategyFlowDocument,
  StrategyFlowPhase,
  StrategyFlowStep,
} from './journeyFlowTypes';
import { validateStrategyFlow } from './journeyFlowTypes';

function nextStepId(prefix: string, existingIds: Set<string>): string {
  let n = 1;
  let id: string;
  do {
    id = `${prefix}-${String(n).padStart(2, '0')}`;
    n++;
  } while (existingIds.has(id));
  return id;
}

function letterSuffix(index: number): string {
  return String.fromCharCode(97 + index);
}

/** Generate a new step id under parent (e.g. step-12 -> step-12-a, step-12-a -> step-12-a-01). */
export function generateStepId(
  parentId: string | null,
  siblingIndex: number,
  existingStepIds: Set<string>
): string {
  if (parentId == null) {
    let n = 1;
    while (existingStepIds.has(`step-${n}`)) n++;
    return `step-${n}`;
  }
  const base = parentId.replace(/^step-/, '');
  const lastPart = base.split('-').pop() ?? '';
  const suffix = /^\d+$/.test(lastPart)
    ? letterSuffix(siblingIndex)
    : (siblingIndex + 1).toString().padStart(2, '0');
  const id = `${parentId}-${suffix}`;
  return existingStepIds.has(id) ? nextStepId(parentId, existingStepIds) : id;
}

/**
 * Insert a step at a specific location (phaseId + parentStepId + index).
 * Siblings at index and after are shifted (order/layout.rowIndex).
 * New step gets a generated id if not provided. Returns validated document.
 */
export function insertStepAt(
  doc: StrategyFlowDocument,
  phaseId: string,
  parentStepId: string | null,
  index: number,
  payload: InsertStepPayload
): StrategyFlowDocument {
  const phaseIds = new Set(doc.phases.map((p) => p.id));
  if (!phaseIds.has(phaseId)) {
    throw new Error(`Phase not found: ${phaseId}`);
  }
  const stepIds = new Set(doc.steps.map((s) => s.id));
  if (parentStepId != null && parentStepId !== '' && !stepIds.has(parentStepId)) {
    throw new Error(`Parent step not found: ${parentStepId}`);
  }

  const siblings = doc.steps
    .filter((s) => s.phaseId === phaseId && s.parentStepId === parentStepId)
    .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));

  const newId =
    payload.id && !stepIds.has(payload.id)
      ? payload.id
      : generateStepId(parentStepId, index, stepIds);
  const maxOrder = doc.steps.length > 0 ? Math.max(...doc.steps.map((s) => s.order), 0) : 0;

  const stepIndex = typeof payload.stepIndex === 'number' ? payload.stepIndex : undefined;
  const newStep: StrategyFlowStep = {
    ...payload,
    id: newId,
    phaseId,
    parentStepId,
    title: payload.title,
    description: payload.description,
    count: payload.count ?? null,
    order: maxOrder + 1,
    stepIndex,
    status: payload.status ?? 'not_started',
    stepType: payload.stepType,
    hasActions: payload.hasActions ?? false,
    definitionStatus: payload.definitionStatus ?? 'draft',
    layout: { rowIndex: index },
    mapStepId: undefined, // Manually added steps are not mapped to any prior step
  };

  const shifted = doc.steps.map((s) => {
    if (s.phaseId !== phaseId || s.parentStepId !== parentStepId) return s;
    const siblingIndex = siblings.findIndex((sib) => sib.id === s.id);
    if (siblingIndex < 0) return s;
    const newRowIndex = siblingIndex >= index ? siblingIndex + 1 : siblingIndex;
    return { ...s, layout: { ...s.layout, rowIndex: newRowIndex } };
  });

  const newSteps = [...shifted, newStep].sort((a, b) => {
    if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
    const pa = a.parentStepId ?? '';
    const pb = b.parentStepId ?? '';
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
  });
  let globalOrder = 1;
  const stepsWithOrder = newSteps.map((s) => ({ ...s, order: globalOrder++ }));

  const newEdges = [...doc.edges];
  if (parentStepId) {
    newEdges.push({ id: `e-sub-${parentStepId}-${newId}`, source: parentStepId, target: newId });
  }

  const next: StrategyFlowDocument = {
    ...doc,
    steps: stepsWithOrder,
    edges: newEdges,
  };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/** Generate a unique phase id (e.g. phase-1, phase-2). */
function generatePhaseId(existingIds: Set<string>): string {
  let n = 1;
  while (existingIds.has(`phase-${n}`)) n++;
  return `phase-${n}`;
}

/**
 * Insert a phase at a specific index (after the phase at that index).
 * index 0 = insert after first phase; index = phases.length - 1 = insert after last phase.
 * Returns validated document.
 */
export function insertPhaseAt(
  doc: StrategyFlowDocument,
  index: number,
  payload: { title: string; phaseName?: string }
): StrategyFlowDocument {
  const phaseIds = new Set(doc.phases.map((p) => p.id));
  const newId = generatePhaseId(phaseIds);
  const sortedPhases = [...doc.phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  const insertAtIndex = Math.min(Math.max(0, index) + 1, sortedPhases.length);
  const title = (payload.title ?? payload.phaseName ?? 'New Phase').trim() || 'New Phase';
  const phaseName = payload.phaseName?.trim() || title;
  const order = sortedPhases.length > 0 ? Math.max(...sortedPhases.map((p) => p.order), 0) + 1 : 1;
  const columnIndex = insertAtIndex;

  const newPhase: StrategyFlowPhase = {
    id: newId,
    order,
    title,
    phaseName,
    phaseIndex: order,
    layout: { columnIndex },
  };

  const newPhases = [...sortedPhases];
  newPhases.splice(insertAtIndex, 0, newPhase);
  // Re-assign columnIndex and order so phases are in sequence
  const phasesWithLayout = newPhases.map((p, i) => ({
    ...p,
    layout: { ...p.layout, columnIndex: i },
    order: i + 1,
    phaseIndex: i + 1,
  }));

  // Phase-to-phase edges are built by strategyFlowToDiagramFlow from phases order; doc.edges holds step edges only
  const next: StrategyFlowDocument = {
    ...doc,
    phases: phasesWithLayout,
    edges: doc.edges,
  };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

export interface RemoveStepOptions {
  /** If true, remove step and all descendants. If false, only remove this node and promote its direct children to the step's parent. Default false. */
  removeDescendants?: boolean;
  /** If true, only filter out the step(s); do not renumber step ids or reassign order. Use for API payloads where backend expects unchanged ids. Default false. */
  skipRenumbering?: boolean;
}

/**
 * Remove a step by id. By default only that node is removed; its direct children are reparented to the step's parent.
 * Set removeDescendants: true to remove the step and all its descendants.
 * Set skipRenumbering: true to just remove the node(s) without reordering or renaming (step-1, step-3, step-4 stay as-is).
 * Cleans edges and execution.stepStates. Returns validated document.
 */
export function removeStep(
  doc: StrategyFlowDocument,
  stepId: string,
  options: RemoveStepOptions = {}
): StrategyFlowDocument {
  const { removeDescendants = false, skipRenumbering = false } = options;
  const step = doc.steps.find((s) => s.id === stepId);
  if (!step) throw new Error(`Step not found: ${stepId}`);

  const toRemove = new Set<string>();
  toRemove.add(stepId);
  if (removeDescendants) {
    let changed = true;
    while (changed) {
      changed = false;
      doc.steps.forEach((s) => {
        if (s.parentStepId && toRemove.has(s.parentStepId) && !toRemove.has(s.id)) {
          toRemove.add(s.id);
          changed = true;
        }
      });
    }
  } else {
    const directChildren = doc.steps
      .filter((s) => s.parentStepId === stepId)
      .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
    if (directChildren.length > 0) {
      const phaseId = step.phaseId;
      const newParentId = step.parentStepId;
      const siblings = doc.steps
        .filter((s) => s.phaseId === phaseId && (s.parentStepId ?? null) === newParentId)
        .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
      const stepRowIndex = siblings.findIndex((s) => s.id === stepId);
      const insertAt = stepRowIndex >= 0 ? stepRowIndex + 1 : 0;
      const n = directChildren.length;
      doc = {
        ...doc,
        steps: doc.steps.map((s) => {
          if (s.parentStepId === stepId) {
            const i = directChildren.findIndex((c) => c.id === s.id);
            return {
              ...s,
              parentStepId: newParentId,
              layout: { ...s.layout, rowIndex: insertAt + i },
            };
          }
          if (
            s.phaseId === phaseId &&
            (s.parentStepId ?? null) === newParentId &&
            s.id !== stepId
          ) {
            const idx = siblings.findIndex((sib) => sib.id === s.id);
            if (idx >= 0 && idx > stepRowIndex) {
              const currentRow = s.layout?.rowIndex ?? idx;
              return { ...s, layout: { ...s.layout, rowIndex: currentRow + n } };
            }
          }
          return s;
        }),
      };
    }
  }

  const steps = doc.steps.filter((s) => !toRemove.has(s.id));
  const edges = doc.edges.filter((e) => !toRemove.has(e.source) && !toRemove.has(e.target));
  const execution = doc.execution?.stepStates
    ? {
        ...doc.execution,
        stepStates: Object.fromEntries(
          Object.entries(doc.execution.stepStates).filter(([k]) => !toRemove.has(k))
        ),
      }
    : doc.execution;

  if (skipRenumbering) {
    const next: StrategyFlowDocument = { ...doc, steps, edges, execution };
    const result = validateStrategyFlow(next);
    if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
    return next;
  }

  const reordered = steps
    .map((s, i) => ({ ...s, order: i + 1 }))
    .sort((a, b) => {
      if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
      const pa = a.parentStepId ?? '';
      const pb = b.parentStepId ?? '';
      if (pa !== pb) return pa.localeCompare(pb);
      return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
    });
  let globalOrder = 1;
  const stepsWithOrder = reordered.map((s) => ({ ...s, order: globalOrder++ }));

  let next: StrategyFlowDocument = { ...doc, steps: stepsWithOrder, edges, execution };
  if (step.parentStepId != null) {
    next = renumberSourceSiblingsAfterMove(next, step.parentStepId);
  }
  next = renumberTopLevelSequence(next);
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/**
 * Renumber top-level steps to a consecutive sequence (step-1, step-2, ... step-N) with no gaps.
 * Nested step ids are updated to match (e.g. step-6-a -> step-5-a when step-6 becomes step-5).
 */
function renumberTopLevelSequence(doc: StrategyFlowDocument): StrategyFlowDocument {
  const topLevelIds = getTopLevelStepIdsInOrder(doc);
  if (topLevelIds.length === 0) return doc;

  const replacements: [string, string][] = [];
  for (let i = topLevelIds.length - 1; i >= 0; i--) {
    const current = topLevelIds[i];
    const desired = `step-${i + 1}`;
    if (current !== desired) replacements.push([current, desired]);
  }
  if (replacements.length === 0) return doc;

  // Apply longer "from" ids first so step-5-a-01 -> step-5 is used before step-5-a -> step-4 (prefix)
  replacements.sort((a, b) => b[0].length - a[0].length);

  const replace = (id: string) => applyIdReplacements(id, replacements);
  const mainNumFromId = (id: string): number | null => {
    const m = id.match(/^step-(\d+)$/);
    return m ? parseInt(m[1], 10) : null;
  };

  const steps = doc.steps.map((s) => {
    const newStepId = replace(s.id);
    const num = mainNumFromId(newStepId);
    return {
      ...s,
      id: newStepId,
      parentStepId: s.parentStepId != null ? replace(s.parentStepId) : null,
      mapStepId: s.mapStepId != undefined ? replace(s.mapStepId) : s.mapStepId,
      stepIndex: num !== null ? num : s.stepIndex,
    };
  });

  const edges = doc.edges.map((e) => {
    const source = replace(e.source);
    const target = replace(e.target);
    return { ...e, id: `e-${source}-${target}`, source, target };
  });

  const execution = doc.execution?.stepStates
    ? {
        ...doc.execution,
        stepStates: Object.fromEntries(
          Object.entries(doc.execution.stepStates).map(([k, v]) => [replace(k), v])
        ),
      }
    : doc.execution;

  const next: StrategyFlowDocument = { ...doc, steps, edges, execution };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/**
 * Reorder steps within a sibling group (same phaseId + parentStepId).
 * orderedStepIds must be exactly the set of sibling step ids in the desired order.
 * Updates layout.rowIndex and global order. Returns validated document.
 */
export function reorderSteps(
  doc: StrategyFlowDocument,
  phaseId: string,
  parentStepId: string | null,
  orderedStepIds: string[]
): StrategyFlowDocument {
  const siblings = doc.steps.filter(
    (s) => s.phaseId === phaseId && s.parentStepId === parentStepId
  );
  const siblingIds = new Set(siblings.map((s) => s.id));
  if (
    orderedStepIds.length !== siblingIds.size ||
    orderedStepIds.some((id) => !siblingIds.has(id))
  ) {
    throw new Error(
      'orderedStepIds must match exactly the sibling step ids for that phase and parent'
    );
  }

  const rowIndexById = new Map<string, number>();
  orderedStepIds.forEach((id, i) => rowIndexById.set(id, i));

  const steps = doc.steps.map((s) => {
    if (s.phaseId !== phaseId || s.parentStepId !== parentStepId) return s;
    const rowIndex = rowIndexById.get(s.id);
    return rowIndex !== undefined ? { ...s, layout: { ...s.layout, rowIndex } } : s;
  });

  const sorted = [...steps].sort((a, b) => {
    if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
    const pa = a.parentStepId ?? '';
    const pb = b.parentStepId ?? '';
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
  });
  let globalOrder = 1;
  const stepsWithOrder = sorted.map((s) => ({ ...s, order: globalOrder++ }));

  const next: StrategyFlowDocument = { ...doc, steps: stepsWithOrder };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/**
 * Move a step to a new location (phaseId + parentStepId + index).
 * Handles renumbering of source and target sibling groups and updates edges.
 * For full move with id renumbering (e.g. 11.A.01 -> 12.A), use the move logic from strategyFlowMoveStep if present; here we do a simpler move that keeps the step id and updates parent/order.
 */
export function moveStepTo(
  doc: StrategyFlowDocument,
  stepId: string,
  targetPhaseId: string,
  targetParentStepId: string | null,
  targetIndex: number
): StrategyFlowDocument {
  const step = doc.steps.find((s) => s.id === stepId);
  if (!step) throw new Error(`Step not found: ${stepId}`);
  if (!doc.phases.some((p) => p.id === targetPhaseId))
    throw new Error(`Phase not found: ${targetPhaseId}`);
  if (targetParentStepId != null && !doc.steps.some((s) => s.id === targetParentStepId)) {
    throw new Error(`Parent step not found: ${targetParentStepId}`);
  }

  const withoutStep = doc.steps.filter((s) => s.id !== stepId);
  const targetSiblings = withoutStep.filter(
    (s) => s.phaseId === targetPhaseId && s.parentStepId === targetParentStepId
  );
  const shifted = withoutStep.map((s) => {
    if (s.phaseId !== targetPhaseId || s.parentStepId !== targetParentStepId) return s;
    const idx = targetSiblings.findIndex((sib) => sib.id === s.id);
    if (idx < 0) return s;
    const newRow = idx >= targetIndex ? idx + 1 : idx;
    return { ...s, layout: { ...s.layout, rowIndex: newRow } };
  });

  const movedStep: StrategyFlowStep = {
    ...step,
    phaseId: targetPhaseId,
    parentStepId: targetParentStepId,
    order: targetIndex,
    layout: { ...step.layout, rowIndex: targetIndex },
  };
  const steps = [...shifted, movedStep].sort((a, b) => {
    if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
    const pa = a.parentStepId ?? '';
    const pb = b.parentStepId ?? '';
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
  });
  let globalOrder = 1;
  const stepsWithOrder = steps.map((s) => ({ ...s, order: globalOrder++ }));

  let edges = doc.edges.filter((e) => !(e.source === stepId || e.target === stepId));
  const parentEdge = targetParentStepId
    ? { id: `e-sub-${targetParentStepId}-${stepId}`, source: targetParentStepId, target: stepId }
    : null;
  if (parentEdge) edges = [...edges, parentEdge];

  const next: StrategyFlowDocument = { ...doc, steps: stepsWithOrder, edges };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/**
 * Get global order of top-level steps (by phase order, then rowIndex). Returns list of step ids.
 */
function getTopLevelStepIdsInOrder(doc: StrategyFlowDocument): string[] {
  const sortedPhases = [...doc.phases].sort(
    (a, b) => (a.layout?.columnIndex ?? a.order - 1) - (b.layout?.columnIndex ?? b.order - 1)
  );
  const ids: string[] = [];
  for (const phase of sortedPhases) {
    const roots = doc.steps
      .filter((s) => s.phaseId === phase.id && s.parentStepId === null)
      .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
    roots.forEach((s) => ids.push(s.id));
  }
  return ids;
}

/**
 * Add a new top-level step at the end of the linear flow and connect it with an edge from the previous last step.
 * Returns validated document.
 */
export function addStepAtEnd(doc: StrategyFlowDocument): StrategyFlowDocument {
  const topLevelIds = getTopLevelStepIdsInOrder(doc);
  if (topLevelIds.length === 0) {
    // Empty canvas: insert first step in first phase
    if (doc.phases.length === 0) return doc;
    const firstPhase = [...doc.phases].sort((a, b) => a.order - b.order)[0];
    return insertStepAt(doc, firstPhase.id, null, 0, {
      title: 'New Step',
      phaseId: firstPhase.id,
      parentStepId: null,
    });
  }
  const lastId = topLevelIds[topLevelIds.length - 1];
  const lastStep = doc.steps.find((s) => s.id === lastId);
  if (!lastStep) return doc;
  const siblings = doc.steps
    .filter((s) => s.phaseId === lastStep.phaseId && s.parentStepId === null)
    .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
  const nextDoc = insertStepAt(doc, lastStep.phaseId, null, siblings.length, {
    title: 'New Step',
    phaseId: lastStep.phaseId,
    parentStepId: null,
  });
  const newStep = nextDoc.steps.find(
    (s) => s.order === Math.max(...nextDoc.steps.map((x) => x.order))
  );
  if (!newStep) return nextDoc;
  const newEdges = [
    ...nextDoc.edges,
    { id: `e-${lastId}-${newStep.id}`, source: lastId, target: newStep.id },
  ];
  return { ...nextDoc, edges: newEdges };
}

/**
 * Copy a step and insert it as a new top-level step (right after the source if top-level, or right after the step's top-level ancestor if it's a sub-step).
 * The copy always becomes a new main step (step-N); subsequent top-level steps shift down.
 * Returns validated document.
 */
export function copyStep(doc: StrategyFlowDocument, stepId: string): StrategyFlowDocument {
  const step = doc.steps.find((s) => s.id === stepId);
  if (!step) return doc;

  const tempId = `step-copy-${stepId}`;
  if (doc.steps.some((s) => s.id === tempId)) return doc;

  const topLevelIds = getTopLevelStepIdsInOrder(doc);
  const insertAfterId = step.parentStepId === null ? stepId : getTopLevelAncestorId(doc, stepId);
  if (!insertAfterId) return doc;

  const insertAfterIndex = topLevelIds.indexOf(insertAfterId);
  if (insertAfterIndex < 0) return doc;

  return copyAsNewTopLevelStep(doc, step, step.phaseId, tempId, insertAfterIndex);
}

function getTopLevelAncestorId(doc: StrategyFlowDocument, stepId: string): string | null {
  let step: StrategyFlowStep | undefined = doc.steps.find((s) => s.id === stepId);
  while (step && step.parentStepId != null) {
    const parentStepId = step.parentStepId;
    step = parentStepId ? doc.steps.find((s) => s.id === parentStepId) : undefined;
  }
  return step?.id ?? null;
}

function copyAsNewTopLevelStep(
  doc: StrategyFlowDocument,
  step: StrategyFlowStep,
  phaseId: string,
  tempId: string,
  insertAfterIndex: number
): StrategyFlowDocument {
  const topLevelIds = getTopLevelStepIdsInOrder(doc);
  const prevStepId = topLevelIds[insertAfterIndex];
  const nextStepId = topLevelIds[insertAfterIndex + 1];

  const siblings = doc.steps
    .filter((s) => s.phaseId === phaseId && s.parentStepId === null)
    .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
  const copyRowIndex = insertAfterIndex + 1;

  const shifted = doc.steps.map((s) => {
    if (s.phaseId !== phaseId || s.parentStepId !== null) return s;
    const idx = siblings.findIndex((sib) => sib.id === s.id);
    if (idx < 0) return s;
    const currentRow = s.layout?.rowIndex ?? idx;
    if (currentRow >= copyRowIndex) {
      return { ...s, layout: { ...s.layout, rowIndex: currentRow + 1 } };
    }
    return s;
  });

  const newStep: StrategyFlowStep = {
    ...step,
    id: tempId,
    phaseId,
    parentStepId: null,
    title: step.title,
    description: step.description,
    count: step.count ?? null,
    order: doc.steps.length + 1,
    stepIndex: undefined,
    status: 'not_started',
    stepType: step.stepType,
    hasActions: step.hasActions ?? false,
    mapStepId: undefined,
    layout: { rowIndex: copyRowIndex },
  };

  const stepsWithCopy = [...shifted, newStep].sort((a, b) => {
    if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
    const pa = a.parentStepId ?? '';
    const pb = b.parentStepId ?? '';
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
  });
  let globalOrder = 1;
  const stepsWithOrder = stepsWithCopy.map((s) => ({ ...s, order: globalOrder++ }));

  let newEdges = doc.edges.filter((e) => !(e.source === prevStepId && e.target === nextStepId));
  newEdges = [...newEdges, { id: `e-${prevStepId}-${tempId}`, source: prevStepId, target: tempId }];
  if (nextStepId) {
    newEdges.push({ id: `e-${tempId}-${nextStepId}`, source: tempId, target: nextStepId });
  }

  const docWithCopy: StrategyFlowDocument = {
    ...doc,
    steps: stepsWithOrder,
    edges: newEdges,
  };

  return renumberSeriesAfterMove(docWithCopy, tempId, phaseId, null, insertAfterIndex + 1);
}

/**
 * Duplicate a step and place it right after the selected step.
 * - Top-level: duplicate becomes the next top-level step (step-N+1), rest shift.
 * - Nested: duplicate is inserted as the next sibling under the same parent; sibling ids renumbered.
 * Returns validated document.
 */
export function duplicateStep(doc: StrategyFlowDocument, stepId: string): StrategyFlowDocument {
  const step = doc.steps.find((s) => s.id === stepId);
  if (!step) return doc;

  const tempId = `step-dup-${stepId}`;
  if (doc.steps.some((s) => s.id === tempId)) return doc;

  const phaseId = step.phaseId;

  if (step.parentStepId === null) {
    const topLevelIds = getTopLevelStepIdsInOrder(doc);
    const insertAfterIndex = topLevelIds.indexOf(stepId);
    if (insertAfterIndex < 0) return doc;
    return copyAsNewTopLevelStep(doc, step, phaseId, tempId, insertAfterIndex);
  }

  return duplicateNestedStep(doc, stepId, step, phaseId, step.parentStepId, tempId);
}

function duplicateNestedStep(
  doc: StrategyFlowDocument,
  stepId: string,
  step: StrategyFlowStep,
  phaseId: string,
  parentStepId: string,
  tempId: string
): StrategyFlowDocument {
  const siblings = doc.steps
    .filter((s) => s.phaseId === phaseId && s.parentStepId === parentStepId)
    .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
  const sourceIndex = siblings.findIndex((s) => s.id === stepId);
  if (sourceIndex < 0) return doc;

  const copyRowIndex = sourceIndex + 1;
  const shifted = doc.steps.map((s) => {
    if (s.phaseId !== phaseId || s.parentStepId !== parentStepId) return s;
    const idx = siblings.findIndex((sib) => sib.id === s.id);
    if (idx < 0) return s;
    const currentRow = s.layout?.rowIndex ?? idx;
    if (currentRow >= copyRowIndex) {
      return { ...s, layout: { ...s.layout, rowIndex: currentRow + 1 } };
    }
    return s;
  });

  const newStep: StrategyFlowStep = {
    ...step,
    id: tempId,
    phaseId,
    parentStepId,
    title: step.title,
    description: step.description,
    count: step.count ?? null,
    order: doc.steps.length + 1,
    stepIndex: undefined,
    status: 'not_started',
    stepType: step.stepType,
    hasActions: step.hasActions ?? false,
    mapStepId: undefined,
    layout: { rowIndex: copyRowIndex },
  };

  const stepsWithCopy = [...shifted, newStep].sort((a, b) => {
    if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
    const pa = a.parentStepId ?? '';
    const pb = b.parentStepId ?? '';
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
  });
  let globalOrder = 1;
  const stepsWithOrder = stepsWithCopy.map((s) => ({ ...s, order: globalOrder++ }));

  const nextSiblingId = siblings[sourceIndex + 1]?.id;
  let newEdges = doc.edges.filter((e) => !(e.source === stepId && e.target === nextSiblingId));
  newEdges = [...newEdges, { id: `e-${stepId}-${tempId}`, source: stepId, target: tempId }];
  if (nextSiblingId) {
    newEdges.push({ id: `e-${tempId}-${nextSiblingId}`, source: tempId, target: nextSiblingId });
  }

  const docWithCopy: StrategyFlowDocument = {
    ...doc,
    steps: stepsWithOrder,
    edges: newEdges,
  };

  return renumberNestedAfterMove(docWithCopy, tempId, phaseId, parentStepId, copyRowIndex);
}

/**
 * Apply id replacements to a string (step id or reference). Handles exact match and prefix match for nested ids (step-7-a -> step-8-a).
 */
function applyIdReplacements(id: string, replacements: [string, string][]): string {
  const out = id;
  for (const [from, to] of replacements) {
    if (out === from) return to;
    if (out.startsWith(from + '-')) return to + out.slice(from.length);
  }
  return out;
}

/**
 * Build the id-replace function used when renumbering series after a move to top-level.
 * Export so callers can resolve the new id of the source parent (e.g. step-6-a -> step-7-a) after renumberSeriesAfterMove.
 */
export function getSeriesRenumberReplace(
  doc: StrategyFlowDocument,
  movedStepId: string,
  _targetPhaseId: string,
  targetParentStepId: string | null,
  _targetIndex: number
): (id: string) => string {
  if (targetParentStepId !== null) return (id: string) => id;

  const topLevelIds = getTopLevelStepIdsInOrder(doc);
  const movedIndex = topLevelIds.indexOf(movedStepId);
  if (movedIndex < 0) return (id: string) => id;

  const seriesNumber = movedIndex + 1;
  const newId = `step-${seriesNumber}`;
  if (movedStepId === newId) return (id: string) => id;

  const mainNumRe = /^step-(\d+)$/;
  const mainNums = new Set<number>();
  topLevelIds.forEach((id) => {
    const m = id.match(mainNumRe);
    if (m) mainNums.add(parseInt(m[1], 10));
  });
  const maxNum = mainNums.size > 0 ? Math.max(...mainNums) : 0;

  const replacements: [string, string][] = [];
  replacements.push([movedStepId, newId]);
  for (let n = maxNum; n >= seriesNumber; n--) {
    replacements.push([`step-${n}`, `step-${n + 1}`]);
  }
  return (id: string) => applyIdReplacements(id, replacements);
}

/**
 * After moving a step to a top-level position, renumber it to the series number at that position (e.g. drop on step 6 -> become step 7)
 * and shift subsequent main steps (step-7 -> step-8, etc.). Updates all references including nested step ids and edges.
 * Only runs when targetParentStepId is null. Returns doc unchanged if target is nested.
 */
export function renumberSeriesAfterMove(
  doc: StrategyFlowDocument,
  movedStepId: string,
  _targetPhaseId: string,
  targetParentStepId: string | null,
  _targetIndex: number
): StrategyFlowDocument {
  if (targetParentStepId !== null) return doc;

  const topLevelIds = getTopLevelStepIdsInOrder(doc);
  const movedIndex = topLevelIds.indexOf(movedStepId);
  if (movedIndex < 0) return doc;

  const seriesNumber = movedIndex + 1;
  const newId = `step-${seriesNumber}`;
  if (movedStepId === newId) return doc;

  const replacements: [string, string][] = [];
  replacements.push([movedStepId, newId]);
  const mainNumRe = /^step-(\d+)$/;
  const mainNums = new Set<number>();
  topLevelIds.forEach((id) => {
    const m = id.match(mainNumRe);
    if (m) mainNums.add(parseInt(m[1], 10));
  });
  const maxNum = mainNums.size > 0 ? Math.max(...mainNums) : 0;
  for (let n = maxNum; n >= seriesNumber; n--) {
    replacements.push([`step-${n}`, `step-${n + 1}`]);
  }
  const replace = (id: string) => applyIdReplacements(id, replacements);

  const mainNumFromId = (id: string): number | null => {
    const m = id.match(/^step-(\d+)$/);
    return m ? parseInt(m[1], 10) : null;
  };

  const steps = doc.steps.map((s) => {
    const newStepId = replace(s.id);
    const num = mainNumFromId(newStepId);
    return {
      ...s,
      id: newStepId,
      parentStepId: s.parentStepId != null ? replace(s.parentStepId) : null,
      mapStepId: s.mapStepId != undefined ? replace(s.mapStepId) : s.mapStepId,
      stepIndex: num !== null ? num : s.stepIndex,
    };
  });

  const edges = doc.edges.map((e) => {
    const source = replace(e.source);
    const target = replace(e.target);
    return { ...e, id: `e-${source}-${target}`, source, target };
  });

  const execution = doc.execution
    ? {
        ...doc.execution,
        stepStates: doc.execution.stepStates
          ? Object.fromEntries(
              Object.entries(doc.execution.stepStates).map(([k, v]) => [replace(k), v])
            )
          : undefined,
      }
    : undefined;

  const next: StrategyFlowDocument = { ...doc, steps, edges, execution };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/**
 * When moving a step to a nested position (under a parent), renumber it and its new siblings
 * so the moved step gets the canonical id for that slot (e.g. step-5-a-01 when dropped as first child of step-5-a).
 */
export function renumberNestedAfterMove(
  doc: StrategyFlowDocument,
  _movedStepId: string,
  targetPhaseId: string,
  targetParentStepId: string | null,
  _targetIndex: number
): StrategyFlowDocument {
  if (targetParentStepId === null) return doc;

  const siblings = doc.steps
    .filter((s) => s.phaseId === targetPhaseId && s.parentStepId === targetParentStepId)
    .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
  if (siblings.length === 0) return doc;

  const siblingIds = new Set(siblings.map((s) => s.id));
  const usedIds = new Set(doc.steps.map((s) => s.id));
  siblingIds.forEach((id) => usedIds.delete(id));

  const mapping = new Map<string, string>();
  for (let i = 0; i < siblings.length; i++) {
    const desiredId = generateStepId(targetParentStepId, i, usedIds);
    mapping.set(siblings[i].id, desiredId);
    usedIds.add(desiredId);
  }

  // Apply (to, z) before (from, to) so we don't overwrite an id that another step needs.
  let remaining = [...mapping.entries()];
  const replacements: [string, string][] = [];
  while (remaining.length > 0) {
    const chosen = remaining.find(([, to]) => !remaining.some(([f]) => f === to));
    if (!chosen) break;
    replacements.push(chosen);
    remaining = remaining.filter(([f]) => f !== chosen[0]);
  }
  replacements.push(...remaining);

  const replace = (id: string): string => {
    for (const [from, to] of replacements) {
      if (id === from) return to;
      if (id.startsWith(from + '-')) return to + id.slice(from.length);
    }
    return id;
  };

  const steps = doc.steps.map((s) => ({
    ...s,
    id: replace(s.id),
    parentStepId: s.parentStepId != null ? replace(s.parentStepId) : null,
    mapStepId: s.mapStepId != undefined ? replace(s.mapStepId) : s.mapStepId,
  }));

  const edges = doc.edges.map((e) => {
    const source = replace(e.source);
    const target = replace(e.target);
    return { ...e, id: `e-${source}-${target}`, source, target };
  });

  const execution = doc.execution
    ? {
        ...doc.execution,
        stepStates: doc.execution.stepStates
          ? Object.fromEntries(
              Object.entries(doc.execution.stepStates).map(([k, v]) => [replace(k), v])
            )
          : undefined,
      }
    : undefined;

  const next: StrategyFlowDocument = { ...doc, steps, edges, execution };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

/**
 * After a step is moved out of a parent, renumber the remaining siblings so they have
 * consecutive ids (e.g. 5 A-02 becomes 5 A-01 when 5 A-01 was dragged out).
 */
export function renumberSourceSiblingsAfterMove(
  doc: StrategyFlowDocument,
  sourceParentStepId: string | null
): StrategyFlowDocument {
  if (sourceParentStepId === null) return doc;

  const siblings = doc.steps
    .filter((s) => s.parentStepId === sourceParentStepId)
    .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
  if (siblings.length === 0) return doc;

  const siblingIds = new Set(siblings.map((s) => s.id));
  const usedIds = new Set(doc.steps.map((s) => s.id));
  siblingIds.forEach((id) => usedIds.delete(id));

  const mapping = new Map<string, string>();
  for (let i = 0; i < siblings.length; i++) {
    const desiredId = generateStepId(sourceParentStepId, i, usedIds);
    mapping.set(siblings[i].id, desiredId);
    usedIds.add(desiredId);
  }

  let remaining = [...mapping.entries()];
  const replacements: [string, string][] = [];
  while (remaining.length > 0) {
    const chosen = remaining.find(([, to]) => !remaining.some(([f]) => f === to));
    if (!chosen) break;
    replacements.push(chosen);
    remaining = remaining.filter(([f]) => f !== chosen[0]);
  }
  replacements.push(...remaining);

  const replace = (id: string): string => {
    for (const [from, to] of replacements) {
      if (id === from) return to;
      if (id.startsWith(from + '-')) return to + id.slice(from.length);
    }
    return id;
  };

  const steps = doc.steps.map((s) => ({
    ...s,
    id: replace(s.id),
    parentStepId: s.parentStepId != null ? replace(s.parentStepId) : null,
    mapStepId: s.mapStepId != undefined ? replace(s.mapStepId) : s.mapStepId,
  }));

  const edges = doc.edges.map((e) => {
    const source = replace(e.source);
    const target = replace(e.target);
    return { ...e, id: `e-${source}-${target}`, source, target };
  });

  const execution = doc.execution
    ? {
        ...doc.execution,
        stepStates: doc.execution.stepStates
          ? Object.fromEntries(
              Object.entries(doc.execution.stepStates).map(([k, v]) => [replace(k), v])
            )
          : undefined,
      }
    : undefined;

  const next: StrategyFlowDocument = { ...doc, steps, edges, execution };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}

export interface DuplicateStepOptions {
  /** If true, duplicate the step and all its descendants (with new ids). Default true. */
  includeDescendants?: boolean;
  /** Sibling index where to insert the duplicate (same parent as original). Default: right after the original (index + 1). */
  insertAtIndex?: number;
}

/**
 * Duplicate a step (and optionally its descendants) with new ids, inserted right after the original by default.
 * Use duplicateStep() for the simple "duplicate right after with renumbering" behavior.
 * New steps get status "not_started" and are not added to execution.stepStates.
 * Returns validated document.
 */
export function duplicateStepWithOptions(
  doc: StrategyFlowDocument,
  stepId: string,
  options: DuplicateStepOptions = {}
): StrategyFlowDocument {
  const { includeDescendants = true, insertAtIndex: requestedIndex } = options;
  const step = doc.steps.find((s) => s.id === stepId);
  if (!step) throw new Error(`Step not found: ${stepId}`);

  const stepIds = new Set(doc.steps.map((s) => s.id));
  const toDuplicate = new Set<string>();
  toDuplicate.add(stepId);
  if (includeDescendants) {
    let changed = true;
    while (changed) {
      changed = false;
      doc.steps.forEach((s) => {
        if (s.parentStepId && toDuplicate.has(s.parentStepId) && !toDuplicate.has(s.id)) {
          toDuplicate.add(s.id);
          changed = true;
        }
      });
    }
  }

  const stepsToClone = doc.steps.filter((s) => toDuplicate.has(s.id));
  const orderByParentThenRow = (a: StrategyFlowStep, b: StrategyFlowStep) => {
    const pa = a.parentStepId ?? '';
    const pb = b.parentStepId ?? '';
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
  };
  const sortedToClone = [...stepsToClone].sort(orderByParentThenRow);

  const idMap = new Map<string, string>();
  const phaseId = step.phaseId;
  const parentStepId = step.parentStepId;

  const siblingsOfOriginal = doc.steps
    .filter((s) => s.phaseId === phaseId && s.parentStepId === parentStepId)
    .sort(orderByParentThenRow);
  const originalSiblingIndex = siblingsOfOriginal.findIndex((s) => s.id === stepId);

  sortedToClone.forEach((s) => {
    const newParentId = s.parentStepId ? (idMap.get(s.parentStepId) ?? null) : null;
    let newId: string;
    if (s.id === stepId) {
      const insertAt = requestedIndex !== undefined ? requestedIndex : originalSiblingIndex + 1;
      newId = generateStepId(parentStepId, insertAt, stepIds);
    } else {
      const sameParentSiblings = sortedToClone
        .filter((x) => x.parentStepId === s.parentStepId)
        .sort(orderByParentThenRow);
      const indexAmongSiblings = sameParentSiblings.findIndex((x) => x.id === s.id);
      if (newParentId === null) {
        throw new Error('Parent ID not found in idMap');
      }
      newId = generateStepId(newParentId, indexAmongSiblings, stepIds);
    }
    idMap.set(s.id, newId);
    stepIds.add(newId);
  });

  const insertAtIndex = requestedIndex !== undefined ? requestedIndex : originalSiblingIndex + 1;

  const duplicatedSteps: StrategyFlowStep[] = sortedToClone.map((s) => {
    const newId = idMap.get(s.id);
    if (!newId) {
      throw new Error(`Step ID ${s.id} not found in idMap`);
    }
    const newParentId = s.parentStepId ? (idMap.get(s.parentStepId) ?? null) : null;
    const isRootDuplicate = s.id === stepId;
    const sameParentDuplicated = sortedToClone
      .filter((x) => (x.parentStepId ?? '') === (s.parentStepId ?? ''))
      .sort(orderByParentThenRow);
    const rowIndex = isRootDuplicate
      ? insertAtIndex
      : sameParentDuplicated.findIndex((x) => x.id === s.id);
    return {
      ...s,
      id: newId,
      parentStepId: newParentId,
      status: 'not_started',
      order: 0,
      layout: { ...s.layout, rowIndex },
    };
  });

  const shifted = doc.steps.map((s) => {
    if (s.phaseId !== phaseId || s.parentStepId !== parentStepId) return s;
    const idx = siblingsOfOriginal.findIndex((sib) => sib.id === s.id);
    if (idx < 0) return s;
    const newRow = idx >= insertAtIndex ? idx + 1 : idx;
    return { ...s, layout: { ...s.layout, rowIndex: newRow } };
  });

  const allSteps = [...shifted.filter((s) => !toDuplicate.has(s.id)), ...duplicatedSteps].sort(
    (a, b) => {
      if (a.phaseId !== b.phaseId) return a.phaseId.localeCompare(b.phaseId);
      const pa = a.parentStepId ?? '';
      const pb = b.parentStepId ?? '';
      if (pa !== pb) return pa.localeCompare(pb);
      return (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order);
    }
  );
  let globalOrder = 1;
  const stepsWithOrder = allSteps.map((s) => ({ ...s, order: globalOrder++ }));

  const newEdges = [...doc.edges];
  duplicatedSteps.forEach((s) => {
    if (s.parentStepId) {
      newEdges.push({
        id: `e-sub-${s.parentStepId}-${s.id}`,
        source: s.parentStepId,
        target: s.id,
      });
    }
  });

  const next: StrategyFlowDocument = {
    ...doc,
    steps: stepsWithOrder,
    edges: newEdges,
  };
  const result = validateStrategyFlow(next);
  if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));
  return next;
}
