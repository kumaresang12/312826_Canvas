/**
 * Mock draft document with phases and steps for testing the canvas
 * when chat panel emits are not available (e.g. use window.loadMockJourneyDraft() in console).
 */

import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';

export const MOCK_PHASE_1_ID = 'phase-1';
export const MOCK_PHASE_2_ID = 'phase-2';

/** Mock journey draft with two phases and steps (matches reference: Phase 1 "Discover client insights", Phase 2 "Develop & refine content"). */
export const mockJourneyDraftWithPhases: StrategyFlowDocument = {
  $schema: 'workflow-definition',
  version: '1',
  workflow: { id: 'mock-workflow', title: 'Strategy' },
  phases: [
    {
      id: MOCK_PHASE_1_ID,
      title: 'Discover client insights',
      order: 1,
      phaseIndex: 1,
      layout: { columnIndex: 0 },
      color: '#4ab8b3', // light teal accent → column gets light teal background
    },
    {
      id: MOCK_PHASE_2_ID,
      title: 'Develop & refine content',
      order: 2,
      phaseIndex: 2,
      layout: { columnIndex: 1 },
      color: '#f59e0b', // amber/orange accent → column gets light orange background
    },
  ],
  steps: [
    {
      id: 'step-1',
      phaseId: MOCK_PHASE_1_ID,
      parentStepId: null,
      title: "Understand the Client's Application Landscape",
      order: 1,
      stepIndex: 1,
      layout: { rowIndex: 0 },
      stepType: 'independent',
      mapStepId: undefined,
    },
    {
      id: 'step-2',
      phaseId: MOCK_PHASE_1_ID,
      parentStepId: null,
      title: 'Identify the Key Business and Technology Problems',
      order: 2,
      stepIndex: 2,
      layout: { rowIndex: 1 },
      stepType: 'prerequisite',
      mapStepId: 'step-1',
    },
    {
      id: 'step-3',
      phaseId: MOCK_PHASE_2_ID,
      parentStepId: null,
      title: 'Identify Relevant Accenture Offerings and Solutions',
      order: 3,
      stepIndex: 3,
      layout: { rowIndex: 0 },
      stepType: 'prerequisite',
      mapStepId: 'step-2',
    },
    {
      id: 'step-4',
      phaseId: MOCK_PHASE_2_ID,
      parentStepId: null,
      title: 'Identify Cases Studies on How Similar Clients Have Solved This Problem',
      order: 4,
      stepIndex: 4,
      layout: { rowIndex: 1 },
      stepType: 'prerequisite',
      mapStepId: 'step-3',
    },
  ],
  edges: [
    { id: 'e-step-1-step-2', source: 'step-1', target: 'step-2' },
    { id: 'e-step-2-step-3', source: 'step-2', target: 'step-3' },
    { id: 'e-step-3-step-4', source: 'step-3', target: 'step-4' },
  ],
  execution: {},
};
