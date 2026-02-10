import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  applyNodeChanges,
  type Node,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import React, { useCallback, useEffect, useState } from 'react';

import { useRightPanel } from '../../contexts/RightPanelContext';
import { useStrategyFlowChannel } from '../../contexts/StrategyFlowChannelContext';
import {
  addStepAtEnd,
  copyStep,
  duplicateStep,
  insertStepAt,
  removeStep,
} from '../../utils/strategyFlowCrud';
import { assertValidStrategyFlow, parseAndValidateStrategyFlow } from '../../utils/strategyFlowTypes';
import type { StrategyFlowDocument, StrategyFlowStep } from '../../utils/strategyFlowTypes';
import { strategyFlowToReactFlow } from '../../utils/strategyFlowToReactFlow';
import type { StepNodeData } from '../../utils/strategyFlowToReactFlow';
import AddStepNode from './AddStepNode';
import SingleLineEdge from './SingleLineEdge';
import StepNode from './StepNode';

import '@xyflow/react/dist/style.css';

import strategyFlowJson from '../../data/strategy-flow.json';

const nodeTypes: NodeTypes = {
  stepNode: StepNode as NodeTypes['stepNode'],
  addStepNode: AddStepNode as NodeTypes['addStepNode'],
};

const edgeTypes: EdgeTypes = {
  singleLine: SingleLineEdge as EdgeTypes['singleLine'],
};

function getInitialDoc(): StrategyFlowDocument {
  const doc = strategyFlowJson as unknown;
  assertValidStrategyFlow(doc);
  return doc as StrategyFlowDocument;
}

/**
 * Strategy flowchart view: loads strategy-flow.json and renders a horizontal linear flow of steps.
 */
export interface StrategyFlowViewProps {
  /** When set, step details are shown in the bottom panel instead of the right panel. */
  onStepSelect?: (step: StrategyFlowStep) => void;
}

const StrategyFlowView: React.FC<StrategyFlowViewProps> = ({ onStepSelect }) => {
  const { openStepConfig } = useRightPanel();
  const { strategyFlowFromChat, clearStrategyFlowFromChat } = useStrategyFlowChannel();
  const [doc, setDoc] = useState<StrategyFlowDocument>(getInitialDoc);
  const [nodes, setNodes] = useState<Node[]>(() => strategyFlowToReactFlow(getInitialDoc()).nodes);
  const [edges, setEdges] = useState(() => strategyFlowToReactFlow(getInitialDoc()).edges);

  // Listener: when chat emits a strategy flow, load it into the canvas
  useEffect(() => {
    if (!strategyFlowFromChat) return;
    const validated = parseAndValidateStrategyFlow(strategyFlowFromChat);
    if (validated) {
      setDoc(validated);
    }
    clearStrategyFlowFromChat();
  }, [strategyFlowFromChat, clearStrategyFlowFromChat]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type !== 'stepNode') return;
      const stepId = node.id;
      const step = doc.steps.find((s) => s.id === stepId);
      if (!step) return;
      const phaseId = (node.data as StepNodeData).phaseId ?? step.phaseId ?? null;
      if (onStepSelect) {
        onStepSelect(step);
      } else {
        openStepConfig({ stepId, phaseId, step });
      }
    },
    [doc.steps, openStepConfig, onStepSelect]
  );

  const handleCopyStep = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        return copyStep(prev, stepId);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleDuplicateStep = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        return duplicateStep(prev, stepId);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleDeleteStep = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        return removeStep(prev, stepId);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleAddStepBelow = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        const step = prev.steps.find((s) => s.id === stepId);
        if (!step) return prev;
        const siblings = prev.steps
          .filter((s) => s.phaseId === step.phaseId && s.parentStepId === step.parentStepId)
          .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
        const index = siblings.findIndex((s) => s.id === stepId);
        if (index < 0) return prev;
        return insertStepAt(prev, step.phaseId, step.parentStepId, index + 1, {
          title: 'New Step',
          phaseId: step.phaseId,
          parentStepId: step.parentStepId,
        });
      } catch {
        return prev;
      }
    });
  }, []);

  const handleAddStepAtEnd = useCallback(() => {
    setDoc((prev) => {
      try {
        return addStepAtEnd(prev);
      } catch {
        return prev;
      }
    });
  }, []);

  useEffect(() => {
    const { nodes: nextNodes, edges: nextEdges } = strategyFlowToReactFlow(doc);
    const nodesWithHandlers = nextNodes.map((n) => {
      if (n.type === 'stepNode') {
        return {
          ...n,
          data: {
            ...n.data,
            onCopyStep: handleCopyStep,
            onDuplicateStep: handleDuplicateStep,
            onDeleteStep: handleDeleteStep,
            onAddStepBelow: handleAddStepBelow,
          },
        };
      }
      if (n.type === 'addStepNode') {
        return {
          ...n,
          data: { ...n.data, onAddStepAtEnd: handleAddStepAtEnd },
        };
      }
      return n;
    });
    setNodes(nodesWithHandlers);
    setEdges(nextEdges);
  }, [doc, handleCopyStep, handleDuplicateStep, handleDeleteStep, handleAddStepBelow, handleAddStepAtEnd]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((prev) => applyNodeChanges(changes, prev));
  }, []);

  return (
    <div className="strategy-flow-view">
      {/* SVG defs for edge connection dots (green circles at line ends) */}
      <svg aria-hidden="true" className="strategy-flow-edge-markers-defs">
        <defs>
          <marker
            id="strategy-flow-edge-dot"
            markerWidth={8}
            markerHeight={8}
            refX={4}
            refY={4}
            orient="auto"
          >
            <circle cx={4} cy={4} r={3} fill="#4ab8b3" />
          </marker>
        </defs>
      </svg>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onNodeClick={handleNodeClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        noDragClassName="nodrag"
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        defaultEdgeOptions={{ type: 'singleLine' }}
        proOptions={{ hideAttribution: true }}
        className="strategy-flow-react-flow"
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#d1d5db" />
        <Controls position="left" showInteractive={false} />
      </ReactFlow>
    </div>
  );
};

export default StrategyFlowView;
