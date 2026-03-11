/**
 * Journey Flow Diagram using React Flow (@xyflow/react).
 * Diagram view: phases left, steps right, connectors; built-in pan/zoom/fitView.
 */

import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react';
import { useCallback, useMemo, useState } from 'react';

import { useStepProgress, useStrategyFlowStore } from '../../stores';
import { insertStepAt } from '../../utils/journeyFlowCrud';
import { strategyFlowToDiagramFlow } from '../../utils/journeyFlowToReactFlow';

import AddNewStepPopover from './AddNewStepPopover';
import DiagramPhaseNode from './DiagramPhaseNode';
import DiagramStepNode from './DiagramStepNode';
import PhaseToPhaseEdge from './PhaseToPhaseEdge';
import PhaseToStepEdge from './PhaseToStepEdge';
import StepToStepEdge from './StepToStepEdge';

import '@xyflow/react/dist/style.css';

const JOURNEY_HEXAGON_ICON = '/images/journey-hexagon.svg';
const JOURNEY_LOADER_BG = '/images/journey-loader-text.svg';
const JOURNEY_PREVIEW_ICON = '/images/journey-preview.svg';
const JOURNEY_ROUTE_ICON = '/images/journey-route.svg';

const TOPBAR_ACTIONS = [
  { key: 'save', src: '/images/journey-save.svg', ariaLabel: 'Save' },
  { key: 'users', src: '/images/journey-users.svg', ariaLabel: 'Users' },
  { key: 'share', src: '/images/journey-share.svg', ariaLabel: 'Share' },
  { key: 'download', src: '/images/journey-download.svg', ariaLabel: 'Download' },
] as const;

const nodeTypes: NodeTypes = {
  diagramPhase: DiagramPhaseNode,
  diagramStep: DiagramStepNode,
};

const edgeTypes: EdgeTypes = {
  phaseToStep: PhaseToStepEdge,
  phaseToPhase: PhaseToPhaseEdge,
  stepToStep: StepToStepEdge,
};

export interface JourneyFlowDiagramReactFlowViewProps {
  journeyRunStarted?: boolean;
  isPreviewSelected?: boolean;
  onTogglePreview?: (toPreview: boolean) => void;
  onShare?: () => void;
  onOpenProjectConfig?: () => void;
}

function DiagramFlowInner({
  nodes,
  edges,
  onShare,
  onOpenProjectConfig,
  journeyRunStarted = false,
  isPreviewSelected = false,
  onTogglePreview,
}: {
  nodes: ReturnType<typeof strategyFlowToDiagramFlow>['nodes'];
  edges: ReturnType<typeof strategyFlowToDiagramFlow>['edges'];
  onShare?: () => void;
  onOpenProjectConfig?: () => void;
  journeyRunStarted?: boolean;
  isPreviewSelected?: boolean;
  onTogglePreview?: (toPreview: boolean) => void;
}) {
  return (
    <div className="journey-flow-view journey-flow-diagram-view journey-flow-diagram-view--reactflow">
      <div className="app-canvas__content-actions app-canvas__content-actions--with-toggle">
        <div className="app-canvas__content-actions-left">
          <button
            type="button"
            className="app-canvas__view-toggle"
            role="switch"
            aria-checked={!isPreviewSelected}
            aria-label="Toggle between Preview and Journey"
            title={
              !journeyRunStarted
                ? 'Preview available after journey run starts'
                : isPreviewSelected
                  ? 'Preview (click for Journey)'
                  : 'Journey (click for Preview)'
            }
            disabled={!journeyRunStarted}
            onClick={() => {
              if (!journeyRunStarted) return;
              if (isPreviewSelected) {
                onTogglePreview?.(false);
              } else {
                onTogglePreview?.(true);
              }
            }}
          >
            <span className="app-canvas__view-toggle-track">
              <span 
                className="app-canvas__view-toggle-thumb" 
                style={{ 
                  transform: isPreviewSelected 
                    ? 'translateY(-50%) translateX(0px)' 
                    : 'translateY(-50%) translateX(30px)' 
                }}
              >
                <img 
                  src={isPreviewSelected ? JOURNEY_PREVIEW_ICON : JOURNEY_ROUTE_ICON} 
                  alt="" 
                  className="app-canvas__view-toggle-thumb-icon" 
                  aria-hidden 
                />
              </span>
              <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--left">
                <img src={JOURNEY_PREVIEW_ICON} alt="" aria-hidden />
              </span>
              <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--right">
                <img src={JOURNEY_ROUTE_ICON} alt="" aria-hidden />
              </span>
            </span>
          </button>
        </div>
        <span className="app-canvas__content-actions-separator" aria-hidden>|</span>
        <div className="app-canvas__content-actions-right">
          {TOPBAR_ACTIONS.map(({ key, src, ariaLabel }) => (
            <button
              key={key}
              type="button"
              className="app-canvas__action-icon"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={key === 'share' ? onShare : key === 'save' ? onOpenProjectConfig : undefined}
            >
              <img src={src} alt="" aria-hidden className="app-canvas__action-icon-img" />
            </button>
          ))}
        </div>
      </div>
      <div className="journey-flow-diagram-reactflow-wrapper">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.2, minZoom: 0.5, maxZoom: 1.2 }}
        onInit={(instance) => {
          if (nodes.length > 0) instance.fitView({ padding: 0.2, duration: 200, minZoom: 0.5, maxZoom: 1.2 });
        }}
        minZoom={0.25}
        maxZoom={1.5}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        proOptions={{ hideAttribution: true }}
        className="journey-flow-diagram-reactflow"
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--color-text-tertiary)" style={{ opacity: 0.4 }} />
        <Controls showInteractive={false} />
      </ReactFlow>
      </div>
    </div>
  );
}

interface AddStepPopoverState {
  stepId: string;
  phaseId: string;
  anchorEl: HTMLElement;
}

function JourneyFlowDiagramReactFlowView({
  journeyRunStarted,
  isPreviewSelected,
  onTogglePreview,
  onShare,
  onOpenProjectConfig,
}: JourneyFlowDiagramReactFlowViewProps) {
  const { document: doc, updateDocument } = useStrategyFlowStore();
  const { completedSteps, currentStartedStepKey } = useStepProgress();
  const [addStepPopover, setAddStepPopover] = useState<AddStepPopoverState | null>(null);
  const completedStepKeys = useMemo(() => new Set(completedSteps), [completedSteps]);

  const handleRequestAddStep = useCallback((stepId: string, phaseId: string, anchorEl: HTMLElement) => {
    setAddStepPopover({ stepId, phaseId, anchorEl });
  }, []);

  const handleAddStepSubmit = useCallback(
    (stepName: string) => {
      if (!addStepPopover) return;
      const { stepId, phaseId } = addStepPopover;
      updateDocument((prev) => {
        try {
          const step = prev.steps.find((s) => s.id === stepId);
          if (!step) return prev;
          const parentStepId = step.parentStepId ?? null;
          const siblings = prev.steps
            .filter((s) => s.phaseId === phaseId && (s.parentStepId ?? null) === parentStepId)
            .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
          const index = siblings.findIndex((s) => s.id === stepId) + 1;
          if (index < 0) return prev;
          return insertStepAt(prev, phaseId, parentStepId, index, {
            title: stepName,
            phaseId,
            parentStepId,
          });
        } catch {
          return prev;
        }
      });
      setAddStepPopover(null);
    },
    [addStepPopover, updateDocument]
  );

  const { nodes, edges } = useMemo(() => {
    if (!doc) return { nodes: [], edges: [] };
    const result = strategyFlowToDiagramFlow(doc, {
      completedStepKeys,
      startedStepKey: currentStartedStepKey,
    });
    const nodesWithAddStep = result.nodes.map((node) => {
      if (node.type === 'diagramStep' && node.data) {
        return {
          ...node,
          data: { ...node.data, onRequestAddStep: handleRequestAddStep },
        };
      }
      return node;
    });
    return { nodes: nodesWithAddStep, edges: result.edges };
  }, [doc, completedStepKeys, currentStartedStepKey, handleRequestAddStep]);

  if (doc === null) {
    return (
      <div
        className="journey-flow-view journey-flow-view--empty"
        data-state="empty"
        style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
      >
        <div className="journey-flow-empty__content">
          <div className="journey-flow-empty__icon" aria-hidden>
            <img src={JOURNEY_HEXAGON_ICON} alt="" className="svg-icon" width={20} height={20} />
          </div>
          <h2 className="journey-flow-empty__title">Start your reinvention journey</h2>
          <p className="journey-flow-empty__subtitle">
            Leverage intelligence, signals, and agents to drive change
          </p>
        </div>
      </div>
    );
  }

  if (!doc || (doc.phases?.length ?? 0) === 0) {
    return (
      <div
        className="journey-flow-view journey-flow-view--empty"
        data-state="empty"
        style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
      >
        <div className="journey-flow-empty__content">
          <div className="journey-flow-empty__icon" aria-hidden>
            <img src={JOURNEY_HEXAGON_ICON} alt="" className="svg-icon" width={20} height={20} />
          </div>
          <h2 className="journey-flow-empty__title">Start your reinvention journey</h2>
          <p className="journey-flow-empty__subtitle">
            Leverage intelligence, signals, and agents to drive change
          </p>
        </div>
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <DiagramFlowInner
        nodes={nodes}
        edges={edges}
        onShare={onShare}
        onOpenProjectConfig={onOpenProjectConfig}
        journeyRunStarted={journeyRunStarted}
        isPreviewSelected={isPreviewSelected}
        onTogglePreview={onTogglePreview}
      />
      <AddNewStepPopover
        anchorEl={addStepPopover?.anchorEl ?? null}
        isOpen={addStepPopover !== null}
        onClose={() => setAddStepPopover(null)}
        onSubmit={handleAddStepSubmit}
        placeholder="Enter the step name"
      />
    </ReactFlowProvider>
  );
}

export default JourneyFlowDiagramReactFlowView;
