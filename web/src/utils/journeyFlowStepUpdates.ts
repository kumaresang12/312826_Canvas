import type { StrategyFlowDocument, StrategyFlowPhase, StrategyFlowStep } from './journeyFlowTypes';

/**
 * Collect steps from flat `steps[]` or hierarchical `phases[].subPhases[].steps[]`.
 */
export function getAllStepsFromFlowDocument(doc: StrategyFlowDocument): StrategyFlowStep[] {
  const flatSteps = Array.isArray(doc.steps) ? doc.steps : [];
  if (flatSteps.length > 0) {
    return flatSteps;
  }

  const hierarchicalSteps: StrategyFlowStep[] = [];
  for (const phase of doc.phases ?? []) {
    const subPhases = (phase as unknown as Record<string, unknown>).subPhases;
    if (!Array.isArray(subPhases)) {
      continue;
    }
    for (const rawSubPhase of subPhases) {
      if (!rawSubPhase || typeof rawSubPhase !== 'object') {
        continue;
      }
      const subPhaseSteps = (rawSubPhase as Record<string, unknown>).steps;
      if (!Array.isArray(subPhaseSteps)) {
        continue;
      }
      for (const rawStep of subPhaseSteps) {
        if (rawStep && typeof rawStep === 'object') {
          hierarchicalSteps.push(rawStep as StrategyFlowStep);
        }
      }
    }
  }

  return hierarchicalSteps;
}

export interface StepConfigUpdatePatch {
  title: string;
  description: string;
  stepType: string;
  execution_mode?: 'agent' | 'human';
  mapStepId?: string | null;
  users?: StrategyFlowStep['users'];
  agent?: StrategyFlowStep['agent'] | null;
  status?: string;
  definitionStatus?: string;
  documents?: StrategyFlowStep['documents'];
}

function hasHierarchicalPhases(doc: StrategyFlowDocument): boolean {
  return (
    doc.phases?.some((phase) => {
      const subPhases = (phase as unknown as Record<string, unknown>).subPhases;
      return Array.isArray(subPhases) && subPhases.length > 0;
    }) ?? false
  );
}

function applyPatchToStepRecord(
  step: Record<string, unknown>,
  patch: StepConfigUpdatePatch,
): Record<string, unknown> {
  const trimmedTitle = patch.title.trim();
  const trimmedDescription = patch.description.trim();
  const next: Record<string, unknown> = {
    ...step,
    title: patch.title,
    description: patch.description,
    stepType: patch.stepType,
    mapStepId: patch.mapStepId,
    users: patch.users,
  };

  if (patch.execution_mode !== undefined) {
    next.execution_mode = patch.execution_mode;
    next.executionMode = patch.execution_mode;
  }
  if (patch.agent !== undefined) {
    next.agent = patch.agent;
  }
  if (patch.status !== undefined) {
    next.status = patch.status;
  }
  if (patch.definitionStatus !== undefined) {
    next.definitionStatus = patch.definitionStatus;
    next.definition_status = patch.definitionStatus;
  }
  if (patch.documents !== undefined) {
    next.documents = patch.documents;
  }
  if (trimmedTitle.length > 0) {
    next['Step Name'] = trimmedTitle;
    next.step_name = trimmedTitle;
    next.stepName = trimmedTitle;
  }
  if (trimmedDescription.length > 0) {
    next.Description = trimmedDescription;
    next.stepDescription = trimmedDescription;
    next.step_description = trimmedDescription;
  } else {
    next.Description = '';
    next.stepDescription = '';
    next.step_description = '';
  }
  if (patch.mapStepId !== undefined) {
    next.mappedStepId = patch.mapStepId;
  }

  return next;
}

function updateStepRecordsById(
  steps: unknown[],
  stepId: string,
  patch: StepConfigUpdatePatch,
): { steps: unknown[]; found: boolean } {
  let found = false;

  const nextSteps = steps.map((rawStep) => {
    if (!rawStep || typeof rawStep !== 'object') {
      return rawStep;
    }

    const step = rawStep as Record<string, unknown>;
    if (step.id === stepId) {
      found = true;
      return applyPatchToStepRecord(step, patch);
    }

    const subSteps = step.subSteps;
    if (Array.isArray(subSteps)) {
      let subFound = false;
      const nextSubSteps = subSteps.map((rawSubStep) => {
        if (!rawSubStep || typeof rawSubStep !== 'object') {
          return rawSubStep;
        }
        const subStep = rawSubStep as Record<string, unknown>;
        if (subStep.id === stepId) {
          subFound = true;
          found = true;
          return applyPatchToStepRecord(subStep, patch);
        }
        return rawSubStep;
      });

      if (subFound) {
        return { ...step, subSteps: nextSubSteps };
      }
    }

    return rawStep;
  });

  return { steps: nextSteps, found };
}

function updatePhasesHierarchy(
  phases: StrategyFlowPhase[],
  stepId: string,
  patch: StepConfigUpdatePatch,
): { phases: StrategyFlowPhase[]; found: boolean } {
  let found = false;

  const nextPhases = phases.map((phase) => {
    const subPhases = (phase as unknown as Record<string, unknown>).subPhases;
    if (!Array.isArray(subPhases)) {
      return phase;
    }

    let phaseUpdated = false;
    const nextSubPhases = subPhases.map((rawSubPhase) => {
      if (!rawSubPhase || typeof rawSubPhase !== 'object') {
        return rawSubPhase;
      }

      const subPhase = rawSubPhase as Record<string, unknown>;
      const steps = subPhase.steps;
      if (!Array.isArray(steps)) {
        return rawSubPhase;
      }

      const { steps: nextSteps, found: stepFound } = updateStepRecordsById(
        steps,
        stepId,
        patch,
      );

      if (stepFound) {
        phaseUpdated = true;
        found = true;
        return { ...subPhase, steps: nextSteps };
      }

      return rawSubPhase;
    });

    if (phaseUpdated) {
      return { ...phase, subPhases: nextSubPhases } as StrategyFlowPhase;
    }

    return phase;
  });

  return { phases: nextPhases, found };
}

/**
 * Apply step configuration edits to a journey draft document.
 * Updates both flat `steps` and hierarchical `phases[].subPhases[].steps[]`
 * (and nested `subSteps`) so PUT /draft payloads reflect overview edits.
 */
export function applyStepConfigUpdateToDocument(
  doc: StrategyFlowDocument,
  stepId: string,
  patch: StepConfigUpdatePatch,
): StrategyFlowDocument {
  let nextPhases = doc.phases;
  let nextSteps = doc.steps;

  if (hasHierarchicalPhases(doc)) {
    const hierarchicalResult = updatePhasesHierarchy(doc.phases, stepId, patch);
    nextPhases = hierarchicalResult.phases;
  }

  const flatResult = updateStepRecordsById(
    Array.isArray(doc.steps) ? doc.steps : [],
    stepId,
    patch,
  );
  if (flatResult.found) {
    nextSteps = flatResult.steps as StrategyFlowStep[];
  }

  const result: StrategyFlowDocument = {
    ...doc,
    phases: nextPhases,
    steps: nextSteps,
  };

  // Mirror hierarchical steps into flat `steps[]` when the draft only stores hierarchy.
  if (hasHierarchicalPhases(result)) {
    const mirrored = getAllStepsFromFlowDocument(result);
    if (mirrored.length > 0) {
      result.steps = mirrored;
    }
  }

  return result;
}
