import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  PanOnScrollMode,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  useViewport,
  type Edge,
  type EdgeTypes,
  type Node,
  type NodeChange,
  type NodeTypes,
} from '@xyflow/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { useRightPanel, useStepProgress, useStrategyFlowStore } from '../../stores';
import { img } from '../../utils/assets';
import AppTooltip from '../AppTooltip';
import {
  addStepAtEnd,
  copyStep,
  duplicateStep,
  getSeriesRenumberReplace,
  insertStepAt,
  moveStepTo,
  removeStep,
  renumberNestedAfterMove,
  renumberSeriesAfterMove,
  renumberSourceSiblingsAfterMove,
} from '../../utils/journeyFlowCrud';
import type { PhaseBackgroundItem, StepNodeData } from '../../utils/journeyFlowToReactFlow';
import { LINEAR_SLOT_WIDTH, strategyFlowToReactFlow } from '../../utils/journeyFlowToReactFlow';
import type { StrategyFlowStep } from '../../utils/journeyFlowTypes';

import FinishNode from './FinishNode';
import PhaseNode from './PhaseNode';
import JourneyFlowEmptyState from './JourneyFlowEmptyState';
import SingleLineEdge from './SingleLineEdge';
import StartNode from './StartNode';
import StepNode from './StepNode';

import '@xyflow/react/dist/style.css';

const JOURNEY_PREVIEW_ICON = img('journey-preview.svg');
const JOURNEY_ROUTE_ICON = img('journey-route.svg');

const TOPBAR_ACTION_KEYS = ['save', 'users', 'share', 'download'] as const;

const nodeTypes: NodeTypes = {
  stepNode: StepNode as NodeTypes['stepNode'],
  startNode: StartNode as NodeTypes['startNode'],
  finishNode: FinishNode as NodeTypes['finishNode'],
  phaseNode: PhaseNode as NodeTypes['phaseNode'],
};

const edgeTypes: EdgeTypes = {
  singleLine: SingleLineEdge as EdgeTypes['singleLine'],
};

const INITIAL_VIEW_PADDING = 24;

/** Fraction of container width reserved as blank space on each side (left and right). Content is centered in the remaining width. */
const HORIZONTAL_MARGIN_RATIO = 0.05;

/** Default viewport: 100% zoom so the flow renders at full scale; phase background occupies 75% of canvas. */
const DEFAULT_VIEWPORT = { x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: 1 };

/** Fallback top offset when content-actions bar height cannot be measured (px). */
const INITIAL_VIEW_PADDING_TOP_PHASES = 32;
/** Minimal top padding so the flow sits close to the top (same place every time new data loads). */
const PHASES_TOP_PADDING_VH = 0.02;
/** Small fixed top gap (px) so content is close to the content-actions bar and stays in the same place. */
const PHASES_VIEWPORT_TOP_PADDING_PX = 8;

/** Returns the height of app-canvas__content-actions so the flow viewport can start just below it (phase headers visible). */
function getContentActionsBarHeight(): number {
  const el = document.querySelector('.app-canvas__content-actions') as HTMLElement | null;
  return el?.offsetHeight ?? INITIAL_VIEW_PADDING_TOP_PHASES;
}

/** Calls fitView only when flow layout key changes (new flow loaded) or step config panel opens/closes. Never fits on new emit with same layout. */
function FitViewAfterLoad({
  flowLayoutKey,
  nodeCount,
  phaseCount,
  isStepConfigOpen,
  firstPhaseHeight = 0,
  phaseRightmost = 0,
  maxPhaseHeight = 0,
}: {
  /** Same structure key as ReactFlow; when unchanged, never run fit (avoids fit on every emit). */
  flowLayoutKey: string;
  nodeCount: number;
  phaseCount: number;
  /** When true, step config panel is open (canvas is narrower); re-fit so content stays centered and visible. */
  isStepConfigOpen?: boolean;
  firstPhaseHeight?: number;
  phaseRightmost?: number;
  /** Max height among phase backgrounds so viewport can fit phases fully (including headers). */
  maxPhaseHeight?: number;
}) {
  const { setViewport, getNodes } = useReactFlow();
  const prevPanelRef = useRef(isStepConfigOpen);
  const hasAlignedPhasesRef = useRef(false);
  /** Last flow layout key we fitted for; do not fit again until this changes or panel toggles. */
  const lastFittedFlowLayoutKeyRef = useRef<string>('');
  /** When layout matches this, skip setViewport to avoid flicker on metadata-only updates. */
  const lastFittedLayoutRef = useRef<string>('');

  const runFit = useCallback(() => {
    if (nodeCount === 0) return;
    const panelChanged = isStepConfigOpen !== prevPanelRef.current;
    if (panelChanged) prevPanelRef.current = isStepConfigOpen ?? false;
    // Only fit when flow layout key changed (new flow) or panel toggled. Never fit on new emit with same layout.
    const layoutKeyChanged = flowLayoutKey !== lastFittedFlowLayoutKeyRef.current;
    if (!layoutKeyChanged && !panelChanged) return;

    const id = setTimeout(() => {
      if (phaseCount > 0) {
        if (!hasAlignedPhasesRef.current) hasAlignedPhasesRef.current = true;
        try {
          const nodes = (getNodes ? getNodes() : []) as Node[];
          const container = document.querySelector('.journey-flow-view') as HTMLElement | null;
          const containerWidth = container?.clientWidth ?? window.innerWidth;
          const containerHeight = container?.clientHeight ?? window.innerHeight;

          if (nodes.length > 0 && containerWidth > 0 && containerHeight > 0) {
            const topOffsetPx = getContentActionsBarHeight();
            const topPaddingPct = containerHeight * PHASES_TOP_PADDING_VH;
            const viewportTop = topOffsetPx + topPaddingPct + PHASES_VIEWPORT_TOP_PADDING_PX;
            const xs = nodes.map((n) => n.position.x ?? 0);
            const minX = Math.min(...xs);
            const maxX = Math.max(
              ...nodes.map((n) => (n.position.x ?? 0) + (n.width ?? LINEAR_SLOT_WIDTH))
            );
            const nodeHeight = (n: Node) =>
              (n as Node & { measured?: { height?: number }; height?: number }).measured?.height ??
              (n as Node & { height?: number }).height ??
              100;
            const minY = Math.min(...nodes.map((n) => n.position.y ?? 0));
            const maxY = Math.max(...nodes.map((n) => (n.position.y ?? 0) + nodeHeight(n)));
            const layoutSignature = `${nodeCount},${phaseCount},${phaseRightmost},${maxPhaseHeight},${isStepConfigOpen},${minX},${maxX},${minY},${maxY}`;
            if (layoutSignature === lastFittedLayoutRef.current) return;
            lastFittedLayoutRef.current = layoutSignature;
            lastFittedFlowLayoutKeyRef.current = flowLayoutKey;

            const nodesWidth = Math.max(0, maxX - minX) + INITIAL_VIEW_PADDING * 2;
            const phaseWidth = Math.max(0, phaseRightmost) + INITIAL_VIEW_PADDING * 2;
            const requiredWidth = Math.max(nodesWidth, phaseWidth);
            const effectiveWidth = containerWidth * (1 - 2 * HORIZONTAL_MARGIN_RATIO);
            const zoomForWidth = effectiveWidth / Math.max(1, requiredWidth);
            // Use full content bounds (all nodes including steps) so fit works with many steps
            const contentHeight = maxY - minY + INITIAL_VIEW_PADDING * 2;
            const requiredHeight = Math.max(contentHeight, maxPhaseHeight, firstPhaseHeight, 1);
            const availableHeight = containerHeight - viewportTop - INITIAL_VIEW_PADDING;
            const zoomForHeight = availableHeight / Math.max(1, requiredHeight);
            const zoom = Math.max(0.25, Math.min(1, zoomForWidth, zoomForHeight));
            // Even left/right space (center horizontally), flow placed at the top
            const contentWidthScreen = (maxX - minX) * zoom;
            const x = (containerWidth - contentWidthScreen) / 2 - minX * zoom;
            const y = viewportTop;
            setViewport({ x, y, zoom });
            lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
            lastFittedLayoutRef.current = `${flowLayoutKey}-${isStepConfigOpen}`;
          } else {
            const layoutSignature = `${nodeCount},${phaseCount},${phaseRightmost},${maxPhaseHeight},${isStepConfigOpen}`;
            if (layoutSignature !== lastFittedLayoutRef.current) {
              lastFittedLayoutRef.current = layoutSignature;
              lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
              const topOffsetPx = getContentActionsBarHeight();
              const container = document.querySelector('.journey-flow-view') as HTMLElement | null;
              const ch = container?.clientHeight ?? window.innerHeight;
              const cw = container?.clientWidth ?? window.innerWidth;
              const viewportTop =
                topOffsetPx + ch * PHASES_TOP_PADDING_VH + PHASES_VIEWPORT_TOP_PADDING_PX;
              setViewport({
                x: Math.max(
                  INITIAL_VIEW_PADDING,
                  cw / 2 - (phaseRightmost + INITIAL_VIEW_PADDING * 2) / 2
                ),
                y: viewportTop,
                zoom: 1,
              });
            }
          }
        } catch {
          lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
          const topOffsetPx = getContentActionsBarHeight();
          const container = document.querySelector('.journey-flow-view') as HTMLElement | null;
          const ch = container?.clientHeight ?? window.innerHeight;
          const cw = container?.clientWidth ?? window.innerWidth;
          const viewportTop =
            topOffsetPx + ch * PHASES_TOP_PADDING_VH + PHASES_VIEWPORT_TOP_PADDING_PX;
          setViewport({
            x: cw / 2 - INITIAL_VIEW_PADDING,
            y: viewportTop,
            zoom: 1,
          });
          lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
          lastFittedLayoutRef.current = `${flowLayoutKey}-${isStepConfigOpen}`;
        }
      } else {
        if (phaseCount === 0) hasAlignedPhasesRef.current = false;
        try {
          const nodesList = (getNodes ? getNodes() : []) as Node[];
          const container = document.querySelector('.journey-flow-view') as HTMLElement | null;
          const cw = container?.clientWidth ?? window.innerWidth;
          const ch = container?.clientHeight ?? window.innerHeight;
          if (nodesList.length > 0 && cw > 0 && ch > 0) {
            const minX = Math.min(...nodesList.map((n) => n.position.x ?? 0));
            const minY = Math.min(...nodesList.map((n) => n.position.y ?? 0));
            const maxX = Math.max(
              ...nodesList.map((n) => (n.position.x ?? 0) + (n.width ?? LINEAR_SLOT_WIDTH))
            );

            const maxY = Math.max(...nodesList.map((n) => (n.position.y ?? 0) + (n.height ?? 100)));

            const flowW = maxX - minX + INITIAL_VIEW_PADDING * 2;
            const flowH = maxY - minY + INITIAL_VIEW_PADDING * 2;
            const effectiveCw = cw * (1 - 2 * HORIZONTAL_MARGIN_RATIO);
            const zoom = Math.max(0.25, Math.min(1, effectiveCw / flowW, ch / flowH));
            const contentW = (maxX - minX) * zoom;
            const x = (cw - contentW) / 2 - minX * zoom;
            const y = INITIAL_VIEW_PADDING - minY * zoom;
            setViewport({ x, y, zoom });
            lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
            lastFittedLayoutRef.current = `${flowLayoutKey}-${isStepConfigOpen}`;
            const layoutSignature = `${nodeCount},0,0,0,${isStepConfigOpen},${minX},${maxX},${minY},${maxY}`;
            if (layoutSignature === lastFittedLayoutRef.current) return;
            lastFittedLayoutRef.current = layoutSignature;
            lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
            setViewport({ x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: 1 });
          }
          lastFittedLayoutRef.current = '';
          lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
          setViewport({ x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: 1 });
          lastFittedFlowLayoutKeyRef.current = flowLayoutKey;
          lastFittedLayoutRef.current = `${flowLayoutKey}-${isStepConfigOpen}`;
        } catch {
          // Ignore viewport fit errors; keep previous viewport
        }
      }
    }, 100);
    return () => clearTimeout(id);
  }, [
    flowLayoutKey,
    nodeCount,
    phaseCount,
    isStepConfigOpen,
    firstPhaseHeight,
    phaseRightmost,
    maxPhaseHeight,
    getNodes,
    setViewport,
  ]);

  useEffect(() => {
    const cleanup = runFit();
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }, [runFit]);
  return null;
}

/** Renders phase backgrounds into a layer behind the flow (so edges stay visible). Syncs with viewport transform. */
function PhaseBackgroundsPortal({
  phaseBackgrounds,
  mountRef,
  onPhaseSelect,
}: {
  phaseBackgrounds: PhaseBackgroundItem[];
  mountRef: React.RefObject<HTMLDivElement | null>;
  onPhaseSelect?: (phase: PhaseBackgroundItem) => void;
}) {
  const { t } = useTranslation('journey');
  const { x, y, zoom } = useViewport();
  const mount = mountRef.current;
  if (!mount || phaseBackgrounds.length === 0) return null;
  const content = (
    <div
      className="journey-flow-phase-backgrounds"
      aria-hidden
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        transform: `translate(${x}px,${y}px) scale(${zoom})`,
        transformOrigin: '0 0',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      {phaseBackgrounds.map((p) => {
        const isPhase2 = p.phaseIndex === 2;
        const isPhase3 = p.phaseIndex === 3;
        const bgStyle = isPhase2
          ? { backgroundColor: 'rgba(217, 164, 57, 0.23)' }
          : isPhase3
            ? { backgroundColor: 'rgba(183, 168, 249, 0.1)' }
            : { backgroundColor: `${p.color}28` };
        const headerBorderColor = isPhase2 ? '#D9A439' : isPhase3 ? '#B7A8F9' : p.color;
        return (
          <div
            key={p.id}
            className="journey-flow-phase-background journey-flow-phase-node"
            style={{
              position: 'absolute',
              left: p.x,
              top: p.y,
              width: p.width,
              height: p.height,
              ...bgStyle,
              borderRadius: 'var(--radius-lg)',
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              className="journey-flow-phase-node__header"
              style={{
                backgroundColor: '#fff',
                borderColor: headerBorderColor,
                pointerEvents: 'auto',
              }}
              onPointerDown={() => onPhaseSelect?.(p)}
              onClick={() => onPhaseSelect?.(p)}
            >
              <div className="journey-flow-phase-node__label-row">
                <span className="journey-flow-phase-node__label">{t('phase?.label', { num: p.phaseIndex })}</span>
              </div>
              <AppTooltip content={p.phaseName ?? p.title ?? undefined}>
                <span className="journey-flow-phase-node__title">
                  {p.phaseName ?? p.title}
                </span>
              </AppTooltip>
            </div>
            <div className="journey-flow-phase-node__body" style={{ flex: 1, minHeight: 0 }} />
          </div>
        );
      })}
    </div>
  );
  return createPortal(content, mount);
}

/**
 * Strategy flowchart view: loads journey-flow.json and renders a horizontal linear flow of steps.
 */
export interface StrategyFlowViewProps {
  /** When set, step details are shown in the bottom panel instead of the right panel. */
  onStepSelect?: (step: StrategyFlowStep) => void;
  /** Whether a journey run has started (enables Preview/Journey toggle). */
  journeyRunStarted?: boolean;
  /** Whether preview mode is selected (content panel only). */
  isPreviewSelected?: boolean;
  /** Called when user toggles between Journey and Preview. Pass true for Preview, false for Journey. */
  onTogglePreview?: (toPreview: boolean) => void;
  /** Called when user clicks Share in the content actions bar. */
  onShare?: () => void;
  /** Called when user clicks Save in the content actions bar (opens project configuration). */
  onOpenProjectConfig?: () => void;
  /** Called when user clicks a step node (e.g. to open content panel). */
  onStepNodeClick?: () => void;
}

const StrategyFlowView: React.FC<StrategyFlowViewProps> = ({
  onStepSelect,
  journeyRunStarted = false,
  isPreviewSelected = false,
  onTogglePreview,
  onShare,
  onOpenProjectConfig,
  onStepNodeClick,
}) => {
  const { t } = useTranslation('journey');
  const { openStepConfig, activeStepId } = useRightPanel();
  const topbarActions = useMemo(
    () =>
      TOPBAR_ACTION_KEYS.map((key) => ({
        key,
        src:
          key === 'save'
            ? img('journey-save.svg')
            : key === 'users'
              ? img('journey-users.svg')
              : key === 'share'
                ? img('journey-share.svg')
                : img('journey-download.svg'),
        ariaLabel: t(`viewToggle?.${key}`),
      })),
    [t]
  );
  const { document: storeDocument, updateDocument } = useStrategyFlowStore();
  const { completedSteps, currentStartedStepKey, failedSteps } = useStepProgress();
  const prevActiveStepIdRef = useRef<string | undefined>(undefined);
  /** Structure-based key: same step count, step ids, phase count => same key (metadata-only emit does not change it). */

  // Call all hooks unconditionally (Rules of Hooks). doc may be null until flow is loaded.
  // Single state so we can update nodes/edges/phaseBackgrounds in one commit and avoid flicker on metadata updates.
  type FlowState = {
    nodes: Node[];
    edges: ReturnType<typeof strategyFlowToReactFlow>['edges'];
    phaseBackgrounds: PhaseBackgroundItem[];
  };
  const [flowState, setFlowState] = useState<FlowState>({
    nodes: [],
    edges: [],
    phaseBackgrounds: [],
  });
  const { nodes, edges, phaseBackgrounds } = flowState;
  const doc = storeDocument;
  const completedStepKeys = React.useMemo(() => new Set(completedSteps), [completedSteps]);
  const failedStepKeys = React.useMemo(() => new Set(failedSteps), [failedSteps]);
  /** Key by layout structure so metadata-only doc updates don't remount ReactFlow (avoids flicker). */
  const flowLayoutKey = React.useMemo(
    () =>
      doc
        ? `${(doc.steps ?? []).length}-${(doc.steps ?? []).map((s) => s.id).join(',')}-${(doc.phases ?? []).length}`
        : 'empty',
    [doc]
  );
  /** When doc updates but layout key is unchanged, skip clearing nodes so viewport is not reset. */
  const prevFlowLayoutKeyRef = useRef<string>('');
  const phaseLayerRef = useRef<HTMLDivElement>(null);
  const [phaseLayerReady, setPhaseLayerReady] = useState(false);
  const setPhaseLayerRef = useCallback(
    (el: HTMLDivElement | null) => {
      (phaseLayerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      if (el && !phaseLayerReady) setPhaseLayerReady(true);
    },
    [phaseLayerReady]
  );

  // Rightmost extent of phase backgrounds (used to compute fit width)
  const phaseRightmost =
    phaseBackgrounds.length > 0 ? Math.max(...phaseBackgrounds.map((p) => p.x + p.width)) : 0;

  const handlePhaseSelect = useCallback((phase: PhaseBackgroundItem) => {
    console.log('Selected phase:', phase);
  }, []);

  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: Node[] }) => {
      const selectedSteps: StepNodeData[] = [];
      const selectedSubSteps: StepNodeData[] = [];

      selectedNodes.forEach((selectedNode) => {
        if (selectedNode.type !== 'stepNode') return;
        const stepData = selectedNode.data as StepNodeData;
        // A sub-step has a non-null parentStepId
        if (stepData?.parentStepId) {
          selectedSubSteps.push(stepData);
        } else {
          selectedSteps.push(stepData);
        }
      });

      if (selectedSteps.length > 0) {
        console.log('Selected steps:', selectedSteps.map((s) => ({ id: s.id, title: s.title, phaseId: s.phaseId })));
      }
      if (selectedSubSteps.length > 0) {
        console.log('Selected sub-steps:', selectedSubSteps.map((s) => ({ id: s.id, title: s.title, parentStepId: s.parentStepId })));
      }
    },
    []
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type !== 'stepNode' || !doc) return;
      const stepId = node.id;
      const step = doc.steps.find((s) => s.id === stepId);
      if (!step) return;
      onStepNodeClick?.();
      const phaseId = (node.data as StepNodeData).phaseId ?? step.phaseId ?? null;
      if (onStepSelect) {
        onStepSelect(step);
      } else {
        openStepConfig({ stepId, phaseId, step });
      }
    },
    [doc?.steps, openStepConfig, onStepSelect, onStepNodeClick]
  );

  const handleCopyStep = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          return copyStep(prev, stepId);
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleDuplicateStep = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          return duplicateStep(prev, stepId);
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleDeleteStep = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          return removeStep(prev, stepId, {
            removeDescendants: true,
            skipRenumbering: true,
          });
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleAddStepBelow = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          const step = prev.steps.find((s) => s.id === stepId);
          if (!step) return prev;
          const siblings = prev.steps
            .filter((s) => s.phaseId === step.phaseId && s.parentStepId === step.parentStepId)
            .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
          const index = siblings.findIndex((s) => s.id === stepId);
          if (index < 0) return prev;
          return insertStepAt(prev, step.phaseId, step.parentStepId, index + 1, {
            title: t('labels?.newStep'),
            phaseId: step.phaseId,
            parentStepId: step.parentStepId,
          });
        } catch {
          return prev;
        }
      });
    },
    [updateDocument, t]
  );

  const handleAddStepAtEnd = useCallback(() => {
    updateDocument((prev) => {
      try {
        return addStepAtEnd(prev);
      } catch {
        return prev;
      }
    });
  }, [updateDocument]);

  useEffect(() => {
    if (!doc) {
      prevFlowLayoutKeyRef.current = 'empty';
      setFlowState({ nodes: [], edges: [], phaseBackgrounds: [] });
      return;
    }
    const layoutKey = flowLayoutKey;
    const structureUnchanged = layoutKey === prevFlowLayoutKeyRef.current && layoutKey !== 'empty';
    prevFlowLayoutKeyRef.current = layoutKey;
    // When only metadata changed (same structure), skip clear so we update in place without flicker.
    if (!structureUnchanged) {
      setFlowState({ nodes: [], edges: [], phaseBackgrounds: [] });
    }
    const result = strategyFlowToReactFlow(doc, {
      completedStepKeys,
      startedStepKey: currentStartedStepKey,
      failedStepKeys,
    });
    const { nodes: nextNodes, phaseBackgrounds: nextPhaseBackgrounds } = result;
    let { edges: nextEdges } = result;
    // Ensure connecting edges are always present when we have multiple flow nodes (fixes intermittent
    // missing edges when document updates come from chat / journey events).
    const flowNodeTypes = new Set(['startNode', 'stepNode', 'finishNode']);
    const flowNodes = nextNodes
      .filter((n) => flowNodeTypes.has(n.type as string))
      .sort((a, b) => a.position.x - b.position.x);
    if (flowNodes.length >= 2 && (nextEdges == null || nextEdges.length === 0)) {
      const fallbackEdges: Edge[] = [];
      for (let i = 0; i < flowNodes.length - 1; i++) {
        fallbackEdges.push({
          id: `e-${flowNodes[i].id}-${flowNodes[i + 1].id}`,
          source: flowNodes[i].id,
          target: flowNodes[i + 1].id,
          type: 'singleLine',
          sourceHandle: 'right',
          targetHandle: 'left',
          data: { phaseColor: '#4ab8b3' },
          style: { stroke: '#4ab8b3' },
        });
      }
      nextEdges = fallbackEdges;
    }

    const nodesWithHandlers = nextNodes.map((n) => {
      if (n.type === 'stepNode') {
        return {
          ...n,
          dragHandle: '.journey-flow-step-node__move-icon',
          selectable: true,
          data: {
            ...n.data,
            onCopyStep: handleCopyStep,
            onDuplicateStep: handleDuplicateStep,
            onDeleteStep: handleDeleteStep,
            onAddStepBelow: handleAddStepBelow,
          },
        };
      }
      if (n.type === 'startNode' || n.type === 'finishNode') {
        return { ...n };
      }
      return n;
    });
    // Single update so nodes/edges/phaseBackgrounds commit together — prevents flicker on metadata re-render.
    setFlowState({
      nodes: nodesWithHandlers,
      edges: nextEdges ?? [],
      phaseBackgrounds: nextPhaseBackgrounds ?? [],
    });
  }, [
    doc,
    flowLayoutKey,
    completedStepKeys,
    currentStartedStepKey,
    failedStepKeys,
    handleCopyStep,
    handleDuplicateStep,
    handleDeleteStep,
    handleAddStepBelow,
    handleAddStepAtEnd,
  ]);

  // When step config is closed, clear node selection so the step node is no longer visually selected
  useEffect(() => {
    const prev = prevActiveStepIdRef.current;
    prevActiveStepIdRef.current = activeStepId;
    if (prev !== undefined && activeStepId === undefined) {
      setFlowState((prevState) => ({
        ...prevState,
        nodes: prevState.nodes.map((n) => ({ ...n, selected: false })),
      }));
    }
  }, [activeStepId]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setFlowState((prev) => ({ ...prev, nodes: applyNodeChanges(changes, prev.nodes) }));
  }, []);

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, draggedNode: Node) => {
      if (draggedNode.type !== 'stepNode' || !doc) return;

      const stepId = draggedNode.id;
      const draggedStep = doc.steps.find((s) => s.id === stepId);
      if (!draggedStep) return;

      const stepNodes = nodes
        .filter((n) => n.type === 'stepNode' && n.id !== stepId)
        .sort((a, b) => a.position.x - b.position.x);

      const draggedX = draggedNode.position.x;

      let targetIndex = stepNodes.length;
      for (let i = 0; i < stepNodes.length; i++) {
        const stepX = stepNodes[i].position.x;
        const midpoint =
          i > 0 ? (stepNodes[i - 1].position.x + stepX) / 2 : stepX - LINEAR_SLOT_WIDTH / 2;
        if (draggedX < midpoint) {
          targetIndex = i;
          break;
        }
      }

      let targetPhaseId: string;
      if (targetIndex < stepNodes.length) {
        const targetStepNode = stepNodes[targetIndex];
        const targetStep = doc.steps.find((s) => s.id === targetStepNode.id);
        targetPhaseId = targetStep?.phaseId ?? draggedStep.phaseId;
      } else if (stepNodes.length > 0) {
        const lastStepNode = stepNodes[stepNodes.length - 1];
        const lastStep = doc.steps.find((s) => s.id === lastStepNode.id);
        targetPhaseId = lastStep?.phaseId ?? draggedStep.phaseId;
      } else {
        targetPhaseId = draggedStep.phaseId;
      }

      // Ensure we have a valid phaseId
      if (!targetPhaseId) {
        return; // Cannot determine target phase, bail out
      }

      // For linear flow, all steps are top-level (parentStepId = null)
      const targetParentStepId: string | null = null;

      const sourceParentStepId = draggedStep.parentStepId ?? null;

      try {
        let nextDoc = moveStepTo(doc, stepId, targetPhaseId, targetParentStepId, targetIndex);
        const seriesReplace = getSeriesRenumberReplace(
          nextDoc,
          stepId,
          targetPhaseId,
          targetParentStepId,
          targetIndex
        );
        const currentSourceParentId =
          sourceParentStepId != null ? seriesReplace(sourceParentStepId) : null;
        nextDoc = renumberSeriesAfterMove(
          nextDoc,
          stepId,
          targetPhaseId,
          targetParentStepId,
          targetIndex
        );
        nextDoc = renumberSourceSiblingsAfterMove(nextDoc, currentSourceParentId);
        const siblings = nextDoc.steps
          .filter((s) => s.phaseId === targetPhaseId && s.parentStepId === targetParentStepId)
          .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
        const currentMovedId = siblings[targetIndex]?.id ?? stepId;
        nextDoc = renumberNestedAfterMove(
          nextDoc,
          currentMovedId,
          targetPhaseId,
          targetParentStepId,
          targetIndex
        );
        updateDocument((_prev) => nextDoc);
      } catch {
        // Move invalid; doc unchanged, effect will reset nodes
      }
    },
    [doc, nodes]
  );

  const contentActionsBar = (
    <div className="app-canvas__content-actions">
      <div className="app-canvas__view-toggle" role="group" aria-label={t('viewToggle?.canvasView')}>
        <AppTooltip
          content={
            !journeyRunStarted
              ? t('viewToggle?.previewAfterRun')
              : isPreviewSelected
                ? t('viewToggle?.previewClickForJourney')
                : t('viewToggle?.journeyClickForPreview')
          }
        >
        <button
          type="button"
          className="app-canvas__view-toggle-pill"
          role="switch"
          aria-checked={!isPreviewSelected}
          aria-label={t('viewToggle?.toggleAria')}
          onClick={() => {
            if (!journeyRunStarted) return;
            if (isPreviewSelected) {
              onTogglePreview?.(false);
            } else {
              onTogglePreview?.(true);
            }
          }}
          disabled={!journeyRunStarted}
        >
          <span className="app-canvas__view-toggle-track">
            <span
              className="app-canvas__view-toggle-thumb"
              style={{
                transform: isPreviewSelected
                  ? 'translateY(-50%) translateX(0)'
                  : 'translateY(-50%) translateX(30px)',
              }}
            >
              {isPreviewSelected ? (
                <img
                  src={JOURNEY_PREVIEW_ICON}
                  alt=""
                  className="app-canvas__view-toggle-thumb-icon"
                  aria-hidden
                />
              ) : (
                <img
                  src={JOURNEY_ROUTE_ICON}
                  alt=""
                  className="app-canvas__view-toggle-thumb-icon"
                  aria-hidden
                />
              )}
            </span>
            <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--left">
              <img src={JOURNEY_PREVIEW_ICON} alt="" aria-hidden />
            </span>
            <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--right">
              <img src={JOURNEY_ROUTE_ICON} alt="" aria-hidden />
            </span>
          </span>
        </button>
        </AppTooltip>
      </div>
      <span className="app-canvas__content-actions-separator" aria-hidden>
        |
      </span>
      <div className="app-canvas__content-actions-right">
        {topbarActions.map(({ key, src, ariaLabel }) => (
          <AppTooltip key={key} content={ariaLabel}>
            <button
              type="button"
              className="app-canvas__action-icon"
              aria-label={ariaLabel}
              onClick={key === 'share' ? onShare : key === 'save' ? onOpenProjectConfig : undefined}
            >
              <img src={src} alt="" aria-hidden className="app-canvas__action-icon-img" />
            </button>
          </AppTooltip>
        ))}
      </div>
    </div>
  );

  // No flow loaded yet: show journey loader only (no content-actions until flow is loaded)
  if (doc === null) {
    return <JourneyFlowEmptyState />;
  }

  return (
    <>
      {contentActionsBar}
      <div className="journey-flow-view">
        {/* SVG defs: circle at source, arrow at target (thin edge, same line) */}
        <svg aria-hidden="true" className="journey-flow-edge-markers-defs">
          <defs>
            <marker
              id="journey-flow-edge-dot"
              markerWidth={5}
              markerHeight={5}
              refX={2.5}
              refY={2.5}
              orient="auto"
            >
              <circle cx={2.5} cy={2.5} r={1.5} fill="#a8c2cb" />
            </marker>
            <marker
              id="journey-flow-edge-arrow"
              markerWidth={8}
              markerHeight={8}
              refX={8}
              refY={4}
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="#a8c2cb" />
            </marker>
          </defs>
        </svg>
        <ReactFlow
          key={`journey-flow-${flowLayoutKey}`}
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onSelectionChange={handleSelectionChange}
          onNodeClick={handleNodeClick}
          onNodeDragStop={onNodeDragStop}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          noDragClassName="nodrag"
          defaultViewport={DEFAULT_VIEWPORT}
          fitView={false}
          fitViewOptions={{ padding: 0.2, maxZoom: 1, minZoom: 0.25 }}
          minZoom={0.25}
          maxZoom={1.5}
          elementsSelectable
          panOnDrag={[1, 2]}
          panOnScroll
          panOnScrollMode={PanOnScrollMode.Vertical}
          zoomOnScroll={false}
          preventScrolling
          selectionOnDrag
          selectionMode={SelectionMode.Partial}
          defaultEdgeOptions={{ type: 'singleLine' }}
          proOptions={{ hideAttribution: true }}
          className="journey-flow-react-flow"
        >
          {phaseBackgrounds.length > 0 && (
            <PhaseBackgroundsPortal
              phaseBackgrounds={phaseBackgrounds}
              mountRef={phaseLayerRef}
              onPhaseSelect={handlePhaseSelect}
            />
          )}
          <FitViewAfterLoad
            flowLayoutKey={flowLayoutKey}
            nodeCount={nodes.length}
            phaseCount={phaseBackgrounds.length}
            isStepConfigOpen={!!activeStepId}
            firstPhaseHeight={phaseBackgrounds[0]?.height}
            phaseRightmost={phaseRightmost}
            maxPhaseHeight={
              phaseBackgrounds.length > 0 ? Math.max(...phaseBackgrounds.map((p) => p.height)) : 0
            }
          />
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={2}
            color="rgba(156, 163, 175, 0.4)"
            style={{ zIndex: -2 }}
          />
          {phaseBackgrounds.length > 0 && (
            <div
              ref={setPhaseLayerRef}
              className="journey-flow-phase-layer"
              aria-hidden
              style={{
                zIndex: 2,
                position: 'absolute',
                left: 0,
                top: 0,
                width: '100%',
                height: '100%',
                overflow: 'hidden',
              }}
            />
          )}
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </>
  );
};

export default StrategyFlowView;
