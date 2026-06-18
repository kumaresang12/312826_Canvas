/**
 * chat/contracts — RIAI chat + journey domain vocabulary.
 *
 * Describes the shape of a conversation with the RIAI backend and the journey
 * it produces. RIAI-specific (a different backend would have a different
 * vocabulary), so it lives inside the chat feature, NOT in the generic
 * `@riai/canvas-contracts`. Both the headless brains and the renderers agree
 * on these types.
 *
 * Ported from the validated POC (chat-journey-reference). During the migration
 * playbook these are reconciled against the real `web/` message/flow types.
 */

// ---- chat ----
export type MessageRole = 'user' | 'assistant';

export type MessagePart =
  | { kind: 'text'; text: string }
  | { kind: 'link'; url: string; label: string };

export interface ChatMessage {
  id: string;
  role: MessageRole;
  parts: MessagePart[];
  createdAt: number;
  /** True while the assistant reply is still streaming in. */
  streaming?: boolean;
}

// ---- journey / canvas (flat StrategyFlowDocument, simplified) ----
export type StepDefinitionStatus = 'draft' | 'defined';
export type StepStatus = 'idle' | 'running' | 'done' | 'failed';

export interface FlowPhase {
  id: string;
  title: string;
  order: number;
}

export interface FlowStep {
  id: string;
  phaseId: string;
  title: string;
  order: number;
  definitionStatus: StepDefinitionStatus;
  status: StepStatus;
  /** Prerequisite step id — edges are DERIVED from this, never authored. */
  prerequisiteStepId?: string;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
}

export interface StrategyFlowDocument {
  journeyId?: string;
  title?: string;
  phases: FlowPhase[];
  steps: FlowStep[];
  edges: FlowEdge[];
}

/** The lightweight inline step shape (the `structuredData.steps` payload). */
export interface RawStep {
  stepNo: number;
  stepName: string;
  prerequisite?: string;
}
