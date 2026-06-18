/**
 * chat/journey — pure document normalization + validation.
 * Edges are DERIVED from each step's prerequisiteStepId, never authored.
 */
import type { StrategyFlowDocument, FlowEdge } from '../contracts';

export function normalizeFlowDocument(doc: StrategyFlowDocument): StrategyFlowDocument {
  const edges: FlowEdge[] = [];
  for (const step of doc.steps) {
    if (step.prerequisiteStepId) {
      edges.push({ id: `edge-${step.prerequisiteStepId}-${step.id}`, source: step.prerequisiteStepId, target: step.id });
    }
  }
  return { ...doc, edges };
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateFlow(doc: StrategyFlowDocument): ValidationResult {
  const errors: string[] = [];
  const phaseIds = new Set(doc.phases.map((p) => p.id));
  const stepIds = new Set<string>();

  for (const step of doc.steps) {
    if (stepIds.has(step.id)) errors.push(`Duplicate step id: ${step.id}`);
    stepIds.add(step.id);
    if (!phaseIds.has(step.phaseId)) errors.push(`Step ${step.id} references missing phase ${step.phaseId}`);
  }
  for (const step of doc.steps) {
    if (step.prerequisiteStepId && !stepIds.has(step.prerequisiteStepId)) {
      errors.push(`Step ${step.id} has dangling prerequisite ${step.prerequisiteStepId}`);
    }
  }
  for (const edge of doc.edges) {
    if (!stepIds.has(edge.source)) errors.push(`Edge ${edge.id} has unknown source ${edge.source}`);
    if (!stepIds.has(edge.target)) errors.push(`Edge ${edge.id} has unknown target ${edge.target}`);
  }
  return { valid: errors.length === 0, errors };
}
