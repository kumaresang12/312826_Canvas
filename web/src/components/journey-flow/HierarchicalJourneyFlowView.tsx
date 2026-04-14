/**
 * Hierarchical Journey Flow View
 * 
 * Renders journey flow with V3 hierarchical structure:
 * Phase → SubPhase → Steps → SubSteps (Activities)
 * 
 * Matching the UI design with:
 * - Collapsible phase cards
 * - Horizontal subphase cards within each phase
 * - Activity lists within each subphase
 */

import React, { useState, useMemo, useCallback, useRef } from 'react';
import { 
  MdExpandMore, 
  MdExpandLess,
  MdPlayArrow,
  MdCheckCircle,
  MdRadioButtonUnchecked,
  MdPending,
  MdError,
  MdZoomIn,
  MdZoomOut,
  MdCenterFocusStrong,
  MdFullscreen,
  MdCameraAlt,
  MdSave,
  MdMoreVert
} from 'react-icons/md';
import { Typography } from '@reinvention-ai/canvas-core';

import type { 
  StrategyFlowDocumentV3, 
  StrategyFlowPhase, 
  StrategyFlowSubPhase, 
  StrategyFlowStep, 
  StrategyFlowSubStep 
} from '../../utils/journeyFlowTypesV3';
import { img } from '../../utils/assets';

// =============================================================================
// Types
// =============================================================================

interface HierarchicalJourneyFlowViewProps {
  document: StrategyFlowDocumentV3;
  onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
  onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
  onRunJourney?: () => void;
  isReadOnly?: boolean;
}

interface PhaseCardProps {
  phase: StrategyFlowPhase;
  phaseIndex: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
  onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
}

interface SubPhaseCardProps {
  subPhase: StrategyFlowSubPhase;
  phase: StrategyFlowPhase;
  phaseIndex: number;
  onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
  onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
}

interface ActivityItemProps {
  subStep: StrategyFlowSubStep;
  step: StrategyFlowStep;
  phaseIndex: number;
  onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
}

// =============================================================================
// Phase Color System
// =============================================================================

/**
 * 7 phase colors that cycle automatically based on phase index
 */
const PHASE_COLORS = [
  '#0079D3', // Blue
  '#B28121', // Gold/Brown
  '#6B57C6', // Purple
  '#0099A5', // Teal
  '#DA41AA', // Pink/Magenta
  '#A650DB', // Violet
  '#66859C', // Slate Blue
] as const;

/**
 * Get phase color by index (cycles through 7 colors)
 */
function getPhaseColor(phaseIndex: number): string {
  return PHASE_COLORS[phaseIndex % PHASE_COLORS.length];
}

/**
 * Opacity values based on element state and type
 * Based on design spec:
 * - Phase name, selection, icons: 25%
 * - Default stroke: 25%
 * - Phase background: 5%
 * - Activity background: 7%
 * - Selection drop shadow: 20%
 */
type PhaseElementType = 'name' | 'stroke' | 'background' | 'activityBackground' | 'selection';
type PhaseState = 'default' | 'selected' | 'hover' | 'completed' | 'active';

function getPhaseOpacity(elementType: PhaseElementType, state: PhaseState = 'default'): number {
  const opacityMap: Record<PhaseElementType, Record<PhaseState, number>> = {
    name: {
      default: 0.25,
      selected: 1,
      hover: 0.4,
      completed: 0.6,
      active: 1,
    },
    stroke: {
      default: 0.25,
      selected: 0.5,
      hover: 0.35,
      completed: 0.4,
      active: 0.5,
    },
    background: {
      default: 0.05,
      selected: 0.12,
      hover: 0.08,
      completed: 0.08,
      active: 0.1,
    },
    activityBackground: {
      default: 0.07,
      selected: 0.15,
      hover: 0.1,
      completed: 0.1,
      active: 0.12,
    },
    selection: {
      default: 0,
      selected: 0.2,
      hover: 0.1,
      completed: 0.05,
      active: 0.15,
    },
  };

  return opacityMap[elementType][state];
}

/**
 * Generate CSS color with opacity from hex color
 */
function colorWithOpacity(hexColor: string, opacity: number): string {
  // Convert hex to RGB
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/**
 * Get all phase styling based on index and state
 */
interface PhaseStyles {
  primaryColor: string;
  nameColor: string;
  strokeColor: string;
  backgroundColor: string;
  activityBackgroundColor: string;
  selectionShadow: string;
}

function getPhaseStyles(phaseIndex: number, state: PhaseState = 'default'): PhaseStyles {
  const primaryColor = getPhaseColor(phaseIndex);
  
  return {
    primaryColor,
    nameColor: colorWithOpacity(primaryColor, getPhaseOpacity('name', state)),
    strokeColor: colorWithOpacity(primaryColor, getPhaseOpacity('stroke', state)),
    backgroundColor: colorWithOpacity(primaryColor, getPhaseOpacity('background', state)),
    activityBackgroundColor: colorWithOpacity(primaryColor, getPhaseOpacity('activityBackground', state)),
    selectionShadow: state === 'selected' 
      ? `0 4px 12px ${colorWithOpacity(primaryColor, getPhaseOpacity('selection', state))}`
      : 'none',
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

function countActivities(phase: StrategyFlowPhase): number {
  let count = 0;
  phase.subPhases?.forEach(subPhase => {
    subPhase.steps?.forEach(step => {
      count += step.subSteps?.length ?? 0;
    });
  });
  return count;
}

function countAgents(phase: StrategyFlowPhase): number {
  const agentNames = new Set<string>();
  phase.subPhases?.forEach(subPhase => {
    subPhase.steps?.forEach(step => {
      if (step.agent?.name) {
        agentNames.add(step.agent.name);
      }
    });
  });
  return agentNames.size;
}

function getStatusIcon(status?: string) {
  switch (status) {
    case 'completed':
      return <MdCheckCircle className="text-green-500" size={16} />;
    case 'running':
      return <MdPending className="text-blue-500 animate-spin" size={16} />;
    case 'failed':
      return <MdError className="text-red-500" size={16} />;
    default:
      return <MdRadioButtonUnchecked className="text-gray-400" size={16} />;
  }
}

// =============================================================================
// Activity Item Component
// =============================================================================

const ActivityItem: React.FC<ActivityItemProps> = ({ subStep, step, phaseIndex, onSubStepClick }) => {
  const phaseStyles = useMemo(() => {
    const state: PhaseState = subStep.status === 'completed' ? 'completed' : 
                               subStep.status === 'running' ? 'active' : 'default';
    return getPhaseStyles(phaseIndex, state);
  }, [phaseIndex, subStep.status]);

  return (
    <div 
      className="flex items-center gap-2 py-2 px-3 rounded-lg cursor-pointer transition-colors group"
      style={{ backgroundColor: phaseStyles.activityBackgroundColor }}
      onClick={() => onSubStepClick?.(subStep, step)}
    >
      <MdExpandMore className="text-[var(--color-text-muted)] group-hover:text-[var(--color-text-default)] shrink-0" size={16} />
      <span className="text-sm text-[var(--color-text-default)] truncate flex-1">
        {subStep.title}
      </span>
      {getStatusIcon(subStep.status)}
    </div>
  );
};

// =============================================================================
// SubPhase Card Component
// =============================================================================

const SubPhaseCard: React.FC<SubPhaseCardProps> = ({ 
  subPhase, 
  phase,
  phaseIndex,
  onStepClick, 
  onSubStepClick 
}) => {
  const activitiesCount = useMemo(() => {
    let count = 0;
    subPhase.steps?.forEach(step => {
      count += step.subSteps?.length ?? 0;
    });
    return count;
  }, [subPhase]);

  const statusText = subPhase.status === 'active' ? 'In Progress' : 
                     subPhase.status === 'completed' ? 'Completed' : 'Yet to start';

  const phaseState: PhaseState = subPhase.status === 'completed' ? 'completed' : 
                                  subPhase.status === 'active' ? 'active' : 'default';
  const phaseStyles = useMemo(() => getPhaseStyles(phaseIndex, phaseState), [phaseIndex, phaseState]);

  return (
    <div 
      className="flex flex-col min-w-[280px] max-w-[320px] rounded-xl overflow-hidden"
      style={{ 
        backgroundColor: phaseStyles.backgroundColor,
        border: `1px solid ${phaseStyles.strokeColor}`,
      }}
    >
      {/* SubPhase Header */}
      <div className="p-4 border-b" style={{ borderColor: phaseStyles.strokeColor }}>
        <div className="flex items-center gap-2 mb-2">
          <span 
            className="text-xs font-medium px-2 py-0.5 rounded-full"
            style={{ 
              backgroundColor: phaseStyles.backgroundColor,
              color: phaseStyles.primaryColor,
              border: `1px solid ${phaseStyles.strokeColor}`,
            }}
          >
            Sub Phase {subPhase.order}
          </span>
        </div>
        <h4 className="text-sm font-semibold text-[var(--color-text-default)] mb-1 line-clamp-2">
          {subPhase.title}
        </h4>
        <p className="text-xs text-[var(--color-text-muted)] line-clamp-2">
          {subPhase.description}
        </p>
        <div className="flex items-center gap-4 mt-3 text-xs text-[var(--color-text-muted)]">
          <span className="flex items-center gap-1">
            <img src="/images/journey-hierarchy.svg" alt="Activities" className="w-3 h-3" />
            {activitiesCount} Activities
          </span>
          <span className="flex items-center gap-1">
            <MdRadioButtonUnchecked size={12} />
            {statusText}
          </span>
        </div>
      </div>

      {/* Activities List */}
      <div className="flex-1 p-2 space-y-1 max-h-[200px] overflow-y-auto">
        {subPhase.steps?.map(step => (
          <React.Fragment key={step.id}>
            {step.subSteps?.map(subStep => (
              <ActivityItem 
                key={subStep.id}
                subStep={subStep}
                step={step}
                phaseIndex={phaseIndex}
                onSubStepClick={onSubStepClick}
              />
            ))}
          </React.Fragment>
        ))}
        {(!subPhase.steps || subPhase.steps.length === 0) && (
          <div className="text-center text-xs text-[var(--color-text-muted)] py-4">
            No activities defined
          </div>
        )}
      </div>
    </div>
  );
};

// =============================================================================
// Phase Card Component
// =============================================================================

const PhaseCard: React.FC<PhaseCardProps> = ({ 
  phase, 
  phaseIndex,
  isExpanded, 
  onToggleExpand,
  onStepClick,
  onSubStepClick
}) => {
  const activitiesCount = useMemo(() => countActivities(phase), [phase]);
  const agentsCount = useMemo(() => countAgents(phase), [phase]);
  const subPhasesCount = phase.subPhases?.length ?? 0;

  // Determine phase state based on status
  const phaseState: PhaseState = phase.status === 'completed' ? 'completed' : 
                                  phase.status === 'active' ? 'active' : 
                                  isExpanded ? 'selected' : 'default';
  
  const phaseStyles = useMemo(() => getPhaseStyles(phaseIndex, phaseState), [phaseIndex, phaseState]);

  return (
    <div 
      className="rounded-2xl overflow-hidden transition-shadow"
      style={{ 
        backgroundColor: phaseStyles.backgroundColor,
        border: `1px solid ${phaseStyles.strokeColor}`,
        boxShadow: phaseStyles.selectionShadow,
      }}
    >
      {/* Phase Header */}
      <div 
        className="flex items-center justify-between p-4 cursor-pointer transition-colors"
        onClick={onToggleExpand}
      >
        <div className="flex items-center gap-3">
          <div 
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ backgroundColor: phaseStyles.primaryColor }}
          >
            <img src="/images/journey-phase.svg" alt="Phase" className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <span 
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{ 
                backgroundColor: phaseStyles.backgroundColor,
                color: phaseStyles.primaryColor,
                border: `1px solid ${phaseStyles.strokeColor}`,
              }}
            >
              Phase {phase.order}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          {/* Stats */}
          <div className="flex items-center gap-6 text-sm" style={{ color: phaseStyles.nameColor }}>
            <span className="flex items-center gap-1.5">
              <img src="/images/journey-subphase.svg" alt="Sub-Phases" className="w-3.5 h-3.5" />
              {String(subPhasesCount).padStart(2, '0')} Sub-Phases
            </span>
            <span className="flex items-center gap-1.5">
              <img src="/images/journey-hierarchy.svg" alt="Activities" className="w-3.5 h-3.5" />
              {String(activitiesCount).padStart(2, '0')} Activities
            </span>
            <span className="flex items-center gap-1.5">
              <img src="/images/journey-agents.svg" alt="Agents" className="w-3.5 h-3.5" />
              {agentsCount} Agents
            </span>
          </div>

          {/* Expand/Collapse Button */}
          <button 
            className="p-1.5 rounded-lg hover:bg-[var(--color-bg-muted)] transition-colors"
            aria-label={isExpanded ? 'Collapse phase' : 'Expand phase'}
          >
            {isExpanded ? (
              <MdExpandLess size={20} style={{ color: phaseStyles.nameColor }} />
            ) : (
              <MdExpandMore size={20} style={{ color: phaseStyles.nameColor }} />
            )}
          </button>
        </div>
      </div>

      {/* Phase Title & Description */}
      <div className="px-4 pb-3">
        <h3 
          className="text-base font-semibold mb-1"
          style={{ color: phaseStyles.primaryColor }}
        >
          {phase.title}
        </h3>
        {phase.description && (
          <p className="text-sm text-[var(--color-text-muted)]">
            {phase.description}
          </p>
        )}
      </div>

      {/* SubPhases Grid - Expanded */}
      {isExpanded && phase.subPhases && phase.subPhases.length > 0 && (
        <div className="px-4 pb-4">
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-600">
            {phase.subPhases.map(subPhase => (
              <SubPhaseCard 
                key={subPhase.id}
                subPhase={subPhase}
                phase={phase}
                phaseIndex={phaseIndex}
                onStepClick={onStepClick}
                onSubStepClick={onSubStepClick}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// Main Component
// =============================================================================

const HierarchicalJourneyFlowView: React.FC<HierarchicalJourneyFlowViewProps> = ({
  document,
  onStepClick,
  onSubStepClick,
  onRunJourney,
  isReadOnly = false
}) => {
  // Track expanded phases - all expanded by default
  const [expandedPhases, setExpandedPhases] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    document.phases.forEach(phase => ids.add(phase.id));
    return ids;
  });

  // Zoom state
  const [zoomLevel, setZoomLevel] = useState(100);
  const contentRef = useRef<HTMLDivElement>(null);
  const MIN_ZOOM = 25;
  const MAX_ZOOM = 200;
  const ZOOM_STEP = 10;

  const handleZoomIn = useCallback(() => {
    setZoomLevel(prev => Math.min(prev + ZOOM_STEP, MAX_ZOOM));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomLevel(prev => Math.max(prev - ZOOM_STEP, MIN_ZOOM));
  }, []);

  const handleFitView = useCallback(() => {
    setZoomLevel(100);
    if (contentRef.current) {
      contentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const togglePhaseExpand = useCallback((phaseId: string) => {
    setExpandedPhases(prev => {
      const next = new Set(prev);
      if (next.has(phaseId)) {
        next.delete(phaseId);
      } else {
        next.add(phaseId);
      }
      return next;
    });
  }, []);

  const totalActivities = useMemo(() => {
    return document.phases.reduce((total, phase) => total + countActivities(phase), 0);
  }, [document.phases]);

  const totalAgents = useMemo(() => {
    const agentNames = new Set<string>();
    document.phases.forEach(phase => {
      phase.subPhases?.forEach(subPhase => {
        subPhase.steps?.forEach(step => {
          if (step.agent?.name) {
            agentNames.add(step.agent.name);
          }
        });
      });
    });
    return agentNames.size;
  }, [document.phases]);

  // Active tab state
  const [activeTab, setActiveTab] = useState('Journey');

  return (
    <div className="flex flex-col h-full bg-[var(--color-bg-subtle)]">
      {/* Header Content - Transparent */}
      <div className="flex items-center justify-between px-6 py-4 bg-transparent border-b border-[var(--color-border-default)]">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold text-[var(--color-text-default)]">
            {document.workflow.title}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] flex items-center gap-1">
            An agentic AI journey using {totalAgents}+ agents to orchestrate demand forecasting
            <button className="text-[var(--color-text-muted)] font-medium hover:text-[var(--color-text-default)] ml-1">Show more ↓</button>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center border border-[var(--color-border-default)] rounded-lg bg-[var(--color-bg-white)]">
            <button
              className="p-2.5 hover:bg-[var(--color-bg-subtle)] transition-colors rounded-l-lg"
              title="File Explorer"
            >
              <img src="/images/file-explorer-journey.svg" alt="File Explorer" className="w-5 h-5" />
            </button>

            <div className="w-px h-6 bg-[var(--color-border-default)]" />

            <button
              className="p-2.5 hover:bg-[var(--color-bg-subtle)] transition-colors"
              title="Save"
            >
              <img src="/images/journey-save.svg" alt="Save" className="w-5 h-5" />
            </button>

            <div className="w-px h-6 bg-[var(--color-border-default)]" />

            <button
              className="p-2.5 hover:bg-[var(--color-bg-subtle)] transition-colors rounded-r-lg"
              title="More Options"
            >
              <MdMoreVert size={20} className="text-[var(--color-text-muted)]" />
            </button>
          </div>

          {!isReadOnly && (
            <button
              onClick={onRunJourney}
              className="flex items-center gap-1.5 px-4 py-2 bg-[var(--color-primary)] text-white font-medium rounded-md hover:bg-[var(--color-primary-hover)] transition-colors"
            >
              Run
            </button>
          )}
        </div>
      </div>

      {/* Tab Navigation Bar - Transparent */}
      <div className="bg-transparent border-b border-[var(--color-border-default)]">
        <div className="flex items-center gap-8 px-6">
          {['Journey', 'Solution', 'Outcomes', 'Architecture', 'Roadmap', 'Dashboard'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`relative py-4 text-base font-medium transition-colors ${
                activeTab === tab
                  ? 'text-[var(--color-text-default)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-default)]'
              }`}
            >
              {tab}
              {activeTab === tab && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[var(--color-primary)] rounded-t-sm" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Phases List - with zoom transform and dot background */}
      <div
        ref={contentRef}
        className="flex-1 overflow-auto relative"
        style={{
          scrollbarWidth: 'thin',
          backgroundColor: 'var(--color-bg-subtle)',
          backgroundImage: `radial-gradient(circle, var(--color-border-default) 1px, transparent 1px)`,
          backgroundSize: `${20 * (zoomLevel / 100)}px ${20 * (zoomLevel / 100)}px`,
        }}
      >
        <div
          className="space-y-4 origin-top-left transition-transform duration-200 p-6"
          style={{
            transform: `scale(${zoomLevel / 100})`,
            transformOrigin: 'top left',
            width: `${10000 / zoomLevel}%`,
          }}
        >
          {document.phases.map((phase, index) => (
            <PhaseCard
              key={phase.id}
              phase={phase}
              phaseIndex={index}
              isExpanded={expandedPhases.has(phase.id)}
              onToggleExpand={() => togglePhaseExpand(phase.id)}
              onStepClick={onStepClick}
              onSubStepClick={onSubStepClick}
            />
          ))}
        </div>
      </div>

      {/* Bottom Toolbar - Zoom Controls */}
      <div className="flex items-center justify-between px-6 py-3 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)]">
        <div className="flex items-center gap-1">
          <button 
            onClick={handleZoomOut}
            disabled={zoomLevel <= MIN_ZOOM}
            className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed" 
            title="Zoom Out"
          >
            <MdZoomOut size={20} className="text-[var(--color-text-muted)]" />
          </button>
          
          <div className="flex items-center gap-1 px-2">
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              value={zoomLevel}
              onChange={(e) => setZoomLevel(Number(e.target.value))}
              className="w-24 h-1.5 bg-[var(--color-bg-subtle)] rounded-full appearance-none cursor-pointer accent-[var(--color-accent-emphasis)]"
            />
            <span className="text-xs text-[var(--color-text-muted)] min-w-[40px] text-center font-medium">
              {zoomLevel}%
            </span>
          </div>
          
          <button 
            onClick={handleZoomIn}
            disabled={zoomLevel >= MAX_ZOOM}
            className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed" 
            title="Zoom In"
          >
            <MdZoomIn size={20} className="text-[var(--color-text-muted)]" />
          </button>
          
          <div className="w-px h-6 bg-[var(--color-border-default)] mx-2" />
          
          <button 
            onClick={handleFitView}
            className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors" 
            title="Fit to View (100%)"
          >
            <MdCenterFocusStrong size={20} className="text-[var(--color-text-muted)]" />
          </button>
        </div>
        
        <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
          <span>{document.phases.length} phases</span>
          <span>•</span>
          <span>{totalActivities} activities</span>
        </div>
      </div>
    </div>
  );
};

export default HierarchicalJourneyFlowView;
