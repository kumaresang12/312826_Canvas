/**
 * Hook to load and manage V3 hierarchical journey flow data
 *
 * Note: To apply the Graphik font family to journey flow UI, ensure your consuming component or global CSS includes:
 *
 *   font-family: 'Graphik', 'Inter', 'Helvetica Neue', Arial, sans-serif;
 *
 * Example (in a React component):
 *   <div style={{ fontFamily: 'Graphik, Inter, Helvetica Neue, Arial, sans-serif' }}>...</div>
 *
 * Or add to your CSS:
 *   body { font-family: 'Graphik', 'Inter', 'Helvetica Neue', Arial, sans-serif; }
 */

import { useState, useEffect, useCallback } from 'react';
import type { StrategyFlowDocumentV3, JourneyFlowV3 } from '../utils/journeyFlowTypesV3';

// Sample V3 data based on journey-flow-v3-hierarchical.json
const SAMPLE_V3_JOURNEY: JourneyFlowV3 = {
  project_id: null,
  flow_json: {
    $schema: 'workflow-definition-v3',
    version: '3',
    workflow: {
      id: 'workflow-diwali-demand',
      title: 'Diwali Demand Spike Optimization',
      description: 'Predict hyper-local Diwali demand at kirana cluster level, model kirana storage and shelf constraints.'
    },
    phases: [
      {
        id: 'phase-1',
        order: 1,
        title: 'Diwali Demand Sensing & Capacity-Constrained Assortment',
        phaseIndex: 1,
        description: 'Predict hyper-local Diwali demand at kirana cluster level, model kirana storage and shelf constraints.',
        subPhases: [
          {
            id: 'subphase-1-1',
            parentPhaseId: 'phase-1',
            title: 'Hyper-Local Festive Demand Forecasting',
            order: 1,
            description: 'Initiate the program, define governance, and align key stakeholders...',
            steps: [
              {
                id: 'step-1-1-1',
                order: 1,
                title: 'Demand Forecasting',
                stepType: 'container',
                subSteps: [
                  {
                    id: 'substep-1-1-1-1',
                    parentStepId: 'step-1-1-1',
                    title: 'Historical Festive Pattern Mining',
                    order: 1,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-1-1-1-2',
                    parentStepId: 'step-1-1-1',
                    title: 'Competitive Promo Scan & Benchmarking',
                    order: 2,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-1-1-1-3',
                    parentStepId: 'step-1-1-1',
                    title: 'Demand Forecast Review & Approval',
                    order: 3,
                    status: 'pending',
                    stepType: 'checkpoint'
                  }
                ]
              }
            ]
          },
          {
            id: 'subphase-1-2',
            parentPhaseId: 'phase-1',
            title: 'Kirana Capacity Profiling & Constraint Modeling',
            order: 2,
            description: 'Evaluate existing processes, systems, and data maturity',
            steps: [
              {
                id: 'step-1-2-1',
                order: 1,
                title: 'Capacity Analysis',
                stepType: 'container',
                subSteps: [
                  {
                    id: 'substep-1-2-1-1',
                    parentStepId: 'step-1-2-1',
                    title: 'Storage Capacity Assessment',
                    order: 1,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-1-2-1-2',
                    parentStepId: 'step-1-2-1',
                    title: 'Capacity Constraint Rule Definition',
                    order: 2,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-1-2-1-3',
                    parentStepId: 'step-1-2-1',
                    title: 'Visual Capacity Validation via Store Audit',
                    order: 3,
                    status: 'pending',
                    stepType: 'checkpoint'
                  }
                ]
              }
            ]
          },
          {
            id: 'subphase-1-3',
            parentPhaseId: 'phase-1',
            title: 'Capacity-Constrained Diwali Assortment with Dead Stock',
            order: 3,
            description: 'Set up required platforms, tools, and infrastructure for execution',
            steps: [
              {
                id: 'step-1-3-1',
                order: 1,
                title: 'Assortment Planning',
                stepType: 'container',
                subSteps: [
                  {
                    id: 'substep-1-3-1-1',
                    parentStepId: 'step-1-3-1',
                    title: 'Festive Assortment Generation',
                    order: 1,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-1-3-1-2',
                    parentStepId: 'step-1-3-1',
                    title: 'Dead Stock Guardrail Calibration',
                    order: 2,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-1-3-1-3',
                    parentStepId: 'step-1-3-1',
                    title: 'Kirana Owner Assortment Approval',
                    order: 3,
                    status: 'pending',
                    stepType: 'decision'
                  }
                ]
              }
            ]
          }
        ]
      },
      {
        id: 'phase-2',
        order: 2,
        title: 'Diwali Demand Sensing & Capacity-Constrained Assortment',
        phaseIndex: 2,
        description: 'Predict hyper-local Diwali demand at kirana cluster level, model kirana storage and shelf constraints.',
        subPhases: [
          {
            id: 'subphase-2-1',
            parentPhaseId: 'phase-2',
            title: 'Hyper-Local Festive Demand Forecasting',
            order: 1,
            description: 'Initiate the program, define governance, and align key stakeholders...',
            steps: [
              {
                id: 'step-2-1-1',
                order: 1,
                title: 'Demand Forecasting Phase 2',
                stepType: 'container',
                subSteps: [
                  {
                    id: 'substep-2-1-1-1',
                    parentStepId: 'step-2-1-1',
                    title: 'Regional Demand Pattern Analysis',
                    order: 1,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-1-1-2',
                    parentStepId: 'step-2-1-1',
                    title: 'Cluster-wise Demand Aggregation',
                    order: 2,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-1-1-3',
                    parentStepId: 'step-2-1-1',
                    title: 'Demand Variance Analysis',
                    order: 3,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-1-1-4',
                    parentStepId: 'step-2-1-1',
                    title: 'Forecast Accuracy Review',
                    order: 4,
                    status: 'pending',
                    stepType: 'checkpoint'
                  }
                ]
              }
            ]
          },
          {
            id: 'subphase-2-2',
            parentPhaseId: 'phase-2',
            title: 'Kirana Capacity Profiling & Constraint Modeling',
            order: 2,
            description: 'Evaluate existing processes, systems, and data maturity',
            steps: [
              {
                id: 'step-2-2-1',
                order: 1,
                title: 'Advanced Capacity Modeling',
                stepType: 'container',
                subSteps: [
                  {
                    id: 'substep-2-2-1-1',
                    parentStepId: 'step-2-2-1',
                    title: 'Dynamic Shelf Space Optimization',
                    order: 1,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-2-1-2',
                    parentStepId: 'step-2-2-1',
                    title: 'Refrigeration Capacity Planning',
                    order: 2,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-2-1-3',
                    parentStepId: 'step-2-2-1',
                    title: 'Peak Period Capacity Stress Test',
                    order: 3,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-2-1-4',
                    parentStepId: 'step-2-2-1',
                    title: 'Capacity Model Validation',
                    order: 4,
                    status: 'pending',
                    stepType: 'checkpoint'
                  }
                ]
              }
            ]
          },
          {
            id: 'subphase-2-3',
            parentPhaseId: 'phase-2',
            title: 'Capacity-Constrained Diwali Assortment with Dead Stock',
            order: 3,
            description: 'Set up required platforms, tools, and infrastructure for execution',
            steps: [
              {
                id: 'step-2-3-1',
                order: 1,
                title: 'Optimized Assortment',
                stepType: 'container',
                subSteps: [
                  {
                    id: 'substep-2-3-1-1',
                    parentStepId: 'step-2-3-1',
                    title: 'Category-wise Assortment Optimization',
                    order: 1,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-3-1-2',
                    parentStepId: 'step-2-3-1',
                    title: 'Dead Stock Liquidation Planning',
                    order: 2,
                    status: 'pending',
                    stepType: 'task'
                  },
                  {
                    id: 'substep-2-3-1-3',
                    parentStepId: 'step-2-3-1',
                    title: 'Final Assortment Sign-off',
                    order: 3,
                    status: 'pending',
                    stepType: 'decision'
                  },
                  {
                    id: 'substep-2-3-1-4',
                    parentStepId: 'step-2-3-1',
                    title: 'Assortment Deployment to Stores',
                    order: 4,
                    status: 'pending',
                    stepType: 'action'
                  }
                ]
              }
            ]
          }
        ]
      }
    ],
    edges: [
      // Phase 1 → SubPhases (sequential)
      { id: 'e-p1-sp1-1', source: 'phase-1', target: 'subphase-1-1', level: 'phase' },
      { id: 'e-sp1-1-sp1-2', source: 'subphase-1-1', target: 'subphase-1-2', level: 'phase' },
      { id: 'e-sp1-2-sp1-3', source: 'subphase-1-2', target: 'subphase-1-3', level: 'phase' },

      // SubPhase 1-1 → Step → SubSteps
      { id: 'e-sp1-1-st1-1-1', source: 'subphase-1-1', target: 'step-1-1-1', level: 'subphase' },
      { id: 'e-st1-1-1-ss1-1-1-1', source: 'step-1-1-1', target: 'substep-1-1-1-1', level: 'step' },
      { id: 'e-ss1-1-1-1-ss1-1-1-2', source: 'substep-1-1-1-1', target: 'substep-1-1-1-2', level: 'step' },
      { id: 'e-ss1-1-1-2-ss1-1-1-3', source: 'substep-1-1-1-2', target: 'substep-1-1-1-3', level: 'step' },

      // SubPhase 1-2 → Step → SubSteps
      { id: 'e-sp1-2-st1-2-1', source: 'subphase-1-2', target: 'step-1-2-1', level: 'subphase' },
      { id: 'e-st1-2-1-ss1-2-1-1', source: 'step-1-2-1', target: 'substep-1-2-1-1', level: 'step' },
      { id: 'e-ss1-2-1-1-ss1-2-1-2', source: 'substep-1-2-1-1', target: 'substep-1-2-1-2', level: 'step' },
      { id: 'e-ss1-2-1-2-ss1-2-1-3', source: 'substep-1-2-1-2', target: 'substep-1-2-1-3', level: 'step' },

      // SubPhase 1-3 → Step → SubSteps
      { id: 'e-sp1-3-st1-3-1', source: 'subphase-1-3', target: 'step-1-3-1', level: 'subphase' },
      { id: 'e-st1-3-1-ss1-3-1-1', source: 'step-1-3-1', target: 'substep-1-3-1-1', level: 'step' },
      { id: 'e-ss1-3-1-1-ss1-3-1-2', source: 'substep-1-3-1-1', target: 'substep-1-3-1-2', level: 'step' },
      { id: 'e-ss1-3-1-2-ss1-3-1-3', source: 'substep-1-3-1-2', target: 'substep-1-3-1-3', level: 'step' },

      // Phase 2 → SubPhases (sequential)
      { id: 'e-p2-sp2-1', source: 'phase-2', target: 'subphase-2-1', level: 'phase' },
      { id: 'e-sp2-1-sp2-2', source: 'subphase-2-1', target: 'subphase-2-2', level: 'phase' },
      { id: 'e-sp2-2-sp2-3', source: 'subphase-2-2', target: 'subphase-2-3', level: 'phase' },

      // SubPhase 2-1 → Step → SubSteps
      { id: 'e-sp2-1-st2-1-1', source: 'subphase-2-1', target: 'step-2-1-1', level: 'subphase' },
      { id: 'e-st2-1-1-ss2-1-1-1', source: 'step-2-1-1', target: 'substep-2-1-1-1', level: 'step' },
      { id: 'e-ss2-1-1-1-ss2-1-1-2', source: 'substep-2-1-1-1', target: 'substep-2-1-1-2', level: 'step' },
      { id: 'e-ss2-1-1-2-ss2-1-1-3', source: 'substep-2-1-1-2', target: 'substep-2-1-1-3', level: 'step' },
      { id: 'e-ss2-1-1-3-ss2-1-1-4', source: 'substep-2-1-1-3', target: 'substep-2-1-1-4', level: 'step' },

      // SubPhase 2-2 → Step → SubSteps
      { id: 'e-sp2-2-st2-2-1', source: 'subphase-2-2', target: 'step-2-2-1', level: 'subphase' },
      { id: 'e-st2-2-1-ss2-2-1-1', source: 'step-2-2-1', target: 'substep-2-2-1-1', level: 'step' },
      { id: 'e-ss2-2-1-1-ss2-2-1-2', source: 'substep-2-2-1-1', target: 'substep-2-2-1-2', level: 'step' },
      { id: 'e-ss2-2-1-2-ss2-2-1-3', source: 'substep-2-2-1-2', target: 'substep-2-2-1-3', level: 'step' },
      { id: 'e-ss2-2-1-3-ss2-2-1-4', source: 'substep-2-2-1-3', target: 'substep-2-2-1-4', level: 'step' },

      // SubPhase 2-3 → Step → SubSteps
      { id: 'e-sp2-3-st2-3-1', source: 'subphase-2-3', target: 'step-2-3-1', level: 'subphase' },
      { id: 'e-st2-3-1-ss2-3-1-1', source: 'step-2-3-1', target: 'substep-2-3-1-1', level: 'step' },
      { id: 'e-ss2-3-1-1-ss2-3-1-2', source: 'substep-2-3-1-1', target: 'substep-2-3-1-2', level: 'step' },
      { id: 'e-ss2-3-1-2-ss2-3-1-3', source: 'substep-2-3-1-2', target: 'substep-2-3-1-3', level: 'step' },
      { id: 'e-ss2-3-1-3-ss2-3-1-4', source: 'substep-2-3-1-3', target: 'substep-2-3-1-4', level: 'step' },
    ],
    execution: {
      status: 'idle',
      progress: {
        percentage: 0,
        success: 0,
        failed: 0,
        warning: 0,
        timeElapsed: '00:00'
      }
    }
  },
  flow_metadata: {
    schemaVersion: '3.0',
    hierarchyLevels: ['phase', 'subPhase', 'step', 'subStep']
  },
  version: 3,
  status: 'ACTIVE',
  journey_title: 'Diwali Demand Spike Optimization'
};

interface UseHierarchicalJourneyFlowOptions {
  journeyId?: string;
  useSampleData?: boolean;
}

interface UseHierarchicalJourneyFlowResult {
  document: StrategyFlowDocumentV3 | null;
  isLoading: boolean;
  error: Error | null;
  reload: () => void;
}

export function useHierarchicalJourneyFlow(
  options: UseHierarchicalJourneyFlowOptions = {}
): UseHierarchicalJourneyFlowResult {
  const { journeyId, useSampleData = true } = options;
  const [document, setDocument] = useState<StrategyFlowDocumentV3 | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      if (useSampleData || !journeyId) {
        // Use sample data for demo
        await new Promise(resolve => setTimeout(resolve, 500)); // Simulate loading
        setDocument(SAMPLE_V3_JOURNEY.flow_json);
      } else {
        // TODO: Fetch from API when journeyId is provided
        // const response = await fetch(`/api/v1/journeys/${journeyId}`);
        // const data = await response.json();
        // setDocument(data.flow_json);
        setDocument(SAMPLE_V3_JOURNEY.flow_json);
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load journey'));
    } finally {
      setIsLoading(false);
    }
  }, [journeyId, useSampleData]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    document,
    isLoading,
    error,
    reload: loadData
  };
}

export { SAMPLE_V3_JOURNEY };
