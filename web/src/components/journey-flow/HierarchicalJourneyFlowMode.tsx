import type { EdgeProps } from '@xyflow/react';
import { Position } from '@xyflow/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
	MdCheck,
	MdInfo,
	MdOutlineRefresh,
} from 'react-icons/md';

import { useStepProgress } from '../../stores/stepProgressStore';
import { img } from '../../utils/assets';
import agentIcon from '../../icons/agent.svg';
import botIcon from '../../icons/bot.svg';
import definedIcon from '../../icons/defined.svg';
import draftIcon from '../../icons/edit-02.svg';
import gitMergeIcon from '../../icons/git-merge.svg';
import layersIcon from '../../icons/layers.svg';
import plusIcon from '../../icons/plus.svg';
import readyForExecutionIcon from '../../icons/ready-for-execution.svg';
import reviewIcon from '../../icons/review.svg';
import rowsIcon from '../../icons/rows-01.svg';
import xCloseIcon from '../../icons/x-close.svg';
import AppTooltip from '../AppTooltip';
import type {
	StrategyFlowDocumentV3,
	StrategyFlowPhase,
	StrategyFlowStep,
	StrategyFlowSubPhase,
	StrategyFlowSubStep,
} from '../../utils/journeyFlowTypesV3';
import PhaseToPhaseEdgeComponent from './PhaseToPhaseEdge';
import PhaseToStepEdge from './PhaseToStepEdge';
import StepToStepEdge from './StepToStepEdge';

type WorkflowView = 'focus' | 'end-to-end';
type DependencyView = 'section' | 'flow';

interface ViewOptionsDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  workflowView: WorkflowView;
  dependencyView: DependencyView;
  onWorkflowViewChange: (view: WorkflowView) => void;
  onDependencyViewChange: (view: DependencyView) => void;
  onSectionClick: () => void;
}

const ViewOptionsDropdown: React.FC<ViewOptionsDropdownProps> = ({
  isOpen,
  onClose,
  triggerRef,
	workflowView: _workflowView,
  dependencyView,
	onWorkflowViewChange: _onWorkflowViewChange,
  onDependencyViewChange,
  onSectionClick
}) => {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (isOpen && triggerRef.current && dropdownRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const dropdownHeight = dropdownRef.current.offsetHeight || 400;
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const spaceAbove = rect.top;
      
      const shouldPlaceAbove = spaceBelow < dropdownHeight + 8 && spaceAbove > spaceBelow;
      
      setPosition({
        top: shouldPlaceAbove ? rect.top - dropdownHeight - 8 : rect.bottom + 8,
        left: rect.left
      });
    }
  }, [isOpen, triggerRef]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const MenuItem: React.FC<{
    icon: React.ReactNode;
    label: string;
    isSelected: boolean;
    onClick: () => void;
  }> = ({ icon, label, isSelected, onClick }) => (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-bg-subtle)] transition-colors rounded-lg"
      style={{
        backgroundColor: isSelected ? 'var(--color-bg-hover)' : 'transparent'
      }}
    >
      <div className="shrink-0 w-6 h-6 flex items-center justify-center">{icon}</div>
      <span className="flex-1 text-left text-base font-medium text-[var(--color-text-default)]">
        {label}
      </span>
      {isSelected && (
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="shrink-0">
          <path d="M16.6668 5L7.50016 14.1667L3.3335 10" stroke="#0079D3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )}
    </button>
  );

  return createPortal(
    <div
      ref={dropdownRef}
      className="fixed bg-[var(--color-bg-default)] rounded-2xl shadow-lg border border-[var(--color-border-default)] z-50"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        padding: '16px'
      }}
    >
      {/* <div className="mb-4">
        <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-3 px-4">
          WORKFLOW
        </div>
        <div className="space-y-1">
          <MenuItem
            icon={<img src={img('journey-focus.svg')} alt="" className="w-6 h-6" />}
            label="Focus (100%)"
            isSelected={workflowView === 'focus'}
            onClick={() => onWorkflowViewChange('focus')}
          />
          <MenuItem
            icon={<img src={img('journey-end-end.svg')} alt="" className="w-6 h-6" />}
            label="End-to-End"
            isSelected={workflowView === 'end-to-end'}
            onClick={() => onWorkflowViewChange('end-to-end')}
          />
        </div>
      </div> */}

      <div>
        <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-3 px-4">
          DEPENDENCY VIEW
        </div>
        <div className="space-y-1">
          <MenuItem
            icon={<img src={img('journey-section.svg')} alt="" className="w-6 h-6" />}
            label="Section"
            isSelected={dependencyView === 'section'}
            onClick={() => {
              onDependencyViewChange('section');
              onSectionClick();
              onClose();
            }}
          />
          <MenuItem
            icon={<img src={img('journey-route.svg')} alt="" className="w-6 h-6" />}
            label="Flow"
            isSelected={dependencyView === 'flow'}
            onClick={() => onDependencyViewChange('flow')}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

interface HierarchicalJourneyFlowModeProps {
	document: StrategyFlowDocumentV3;
	onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
	onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
	onExitMode?: () => void;
	getPhaseColor: (phaseIndex: number) => string;
	colorWithOpacity: (hexColor: string, opacity: number) => string;
}

const CARD_HEIGHT = 144;
const CARD_TOP_BADGE_SPACE = 12;
const CARD_TOTAL_HEIGHT = CARD_HEIGHT + CARD_TOP_BADGE_SPACE;
const CARD_STACK_GAP = 12;
const CARD_CENTER_Y = CARD_TOP_BADGE_SPACE + CARD_HEIGHT / 2;

function createStaticEdgeProps({
	id,
	sourceX,
	sourceY,
	targetX,
	targetY,
	data,
	sourcePosition = Position.Right,
	targetPosition = Position.Left,
}: {
	id: string;
	sourceX: number;
	sourceY: number;
	targetX: number;
	targetY: number;
	data?: EdgeProps['data'];
	sourcePosition?: EdgeProps['sourcePosition'];
	targetPosition?: EdgeProps['targetPosition'];
}): EdgeProps {
	return {
		id,
		type: undefined,
		animated: false,
		data,
		style: undefined,
		selected: false,
		source: '',
		target: '',
		selectable: false,
		deletable: false,
		sourceX,
		sourceY,
		targetX,
		targetY,
		sourcePosition,
		targetPosition,
		label: undefined,
		labelStyle: undefined,
		labelShowBg: false,
		labelBgStyle: undefined,
		labelBgPadding: undefined,
		labelBgBorderRadius: undefined,
		sourceHandleId: null,
		targetHandleId: null,
		markerStart: undefined,
		markerEnd: undefined,
		pathOptions: undefined,
		interactionWidth: undefined,
	};
}

function getActivityCountForStep(step: StrategyFlowStep): number {
	if (step.stepType === 'container' && (step.subSteps?.length ?? 0) > 0) {
		return step.subSteps?.length ?? 0;
	}
	return 1;
}

function countActivities(phase: StrategyFlowPhase): number {
	let count = 0;
	phase.subPhases?.forEach(subPhase => {
		subPhase.steps?.forEach(step => {
			count += getActivityCountForStep(step);
		});
	});
	return count;
}

function hasPrimaryAgentMapping(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false;

	const record = value as Record<string, unknown>;

	const hasAnyNonEmptyString = (source: Record<string, unknown>, keys: string[]): boolean => {
		return keys.some((key) => typeof source[key] === 'string' && source[key].trim().length > 0);
	};

	const hasAgentLikeValue = (candidate: unknown): boolean => {
		if (!candidate) return false;
		if (typeof candidate === 'string') return candidate.trim().length > 0;
		if (typeof candidate !== 'object') return false;

		const candidateRecord = candidate as Record<string, unknown>;

		if (hasAnyNonEmptyString(candidateRecord, [
			'agentId',
			'agent_id',
			'id',
			'primaryAgentId',
			'primary_agent_id',
			'stepAgentId',
			'agentName',
			'agent_name',
			'name',
			'primaryAgentName',
			'primary_agent_name',
		])) {
			return true;
		}

		const nestedAgent = candidateRecord.agent;
		if (nestedAgent && typeof nestedAgent === 'object') {
			return hasAgentLikeValue(nestedAgent);
		}

		return false;
	};

	if (hasAnyNonEmptyString(record, [
		'primaryAgentId',
		'primary_agent_id',
		'primaryAgentName',
		'primary_agent_name',
		'stepAgentId',
		'agentId',
		'agent_id',
		'agentName',
		'agent_name',
	])) {
		return true;
	}

	if (hasAgentLikeValue(record.primaryAgent ?? record.primary_agent)) {
		return true;
	}

	const parseAgentMatches = (source: unknown): Record<string, unknown> | null => {
		if (!source) return null;
		if (typeof source === 'string') {
			try {
				const parsed = JSON.parse(source);
				return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
			} catch {
				return null;
			}
		}
		return typeof source === 'object' ? (source as Record<string, unknown>) : null;
	};

	const agentMatches = parseAgentMatches(record.agent_matches ?? record.agentMatches);
	if (agentMatches) {
		if (hasAgentLikeValue(agentMatches.primaryAgent ?? agentMatches.primary_agent)) {
			return true;
		}

		if (hasAnyNonEmptyString(agentMatches, [
			'primaryAgentId',
			'primary_agent_id',
			'primaryAgentName',
			'primary_agent_name',
			'agentId',
			'agent_id',
			'agentName',
			'agent_name',
		])) {
			return true;
		}
	}

	if (record.agent) {
		return hasAgentLikeValue(record.agent);
	}

	return false;
}

function countAgents(phase: StrategyFlowPhase): number {
	let mappedPrimaryAgentsCount = 0;

	phase.subPhases?.forEach(subPhase => {
		subPhase.steps?.forEach(step => {
			const stepHasPrimaryAgent = hasPrimaryAgentMapping(step);
			const subSteps = step.subSteps ?? [];

			if (step.stepType === 'container' && subSteps.length > 0) {
				subSteps.forEach((subStep) => {
					if (hasPrimaryAgentMapping(subStep) || stepHasPrimaryAgent) {
						mappedPrimaryAgentsCount += 1;
					}
				});
				return;
			}

			if (stepHasPrimaryAgent) {
				mappedPrimaryAgentsCount += 1;
			}
		});
	});

	return mappedPrimaryAgentsCount;
}

const ICON_FILTER_TRANSITION = 'filter 0.2s ease-in-out';

const PHASE_ICON_HUE_ROTATION_BY_COLOR: Record<string, number> = {
	'#0079d3': 0,
	'#b28121': -170,
	'#6b57c6': 50,
	'#0099a5': -30,
	'#da41aa': 120,
	'#a650db': 70,
	'#66859c': -10,
};

function getPhaseIconFilter(color: string): string {
	const normalizedColor = color.trim().toLowerCase();
	const hueRotation = PHASE_ICON_HUE_ROTATION_BY_COLOR[normalizedColor];
	if (typeof hueRotation !== 'number') {
		return 'none';
	}
	return `hue-rotate(${hueRotation}deg)`;
}

const ColoredIcon: React.FC<{ src: string; alt: string; color: string; className?: string }> = ({
	src,
	alt,
	color,
	className = 'h-3.5 w-3.5',
}) => (
	<img
		src={src}
		alt={alt}
		className={`inline-block shrink-0 ${className}`}
		style={{
			filter: getPhaseIconFilter(color),
			transition: ICON_FILTER_TRANSITION,
		}}
	/>
);

const PhaseToSubPhaseEdge: React.FC = () => {
	const width = 56;
	const edgeProps = createStaticEdgeProps({
		id: 'phase-to-subphase',
		sourceX: 0,
		sourceY: CARD_CENTER_Y,
		targetX: width,
		targetY: CARD_CENTER_Y,
		data: { isSingleStep: true },
	});

	return (
		<div className="hidden lg:block relative shrink-0" style={{ width, height: CARD_TOTAL_HEIGHT }} aria-hidden="true">
			<svg width={width} height={CARD_TOTAL_HEIGHT} className="absolute inset-0 overflow-visible">
				<PhaseToStepEdge {...edgeProps} />
			</svg>
		</div>
	);
};

const SubPhaseToActivityEdges: React.FC<{ count: number }> = ({ count }) => {
	const safeCount = Math.max(1, count);
	const width = 64;
	const height = safeCount * CARD_TOTAL_HEIGHT + (safeCount - 1) * CARD_STACK_GAP;
	const spineX = 24;

	const targets = Array.from({ length: safeCount }).map((_, index) => {
		return CARD_CENTER_Y + index * (CARD_TOTAL_HEIGHT + CARD_STACK_GAP);
	});

	return (
		<div className="hidden lg:block relative shrink-0" style={{ width, height }} aria-hidden="true">
			<svg width={width} height={height} className="absolute inset-0 overflow-visible">
				{targets.map((targetY, index) => (
					(() => {
						const edgeProps = createStaticEdgeProps({
							id: `subphase-activity-${index}`,
							sourceX: 0,
							sourceY: CARD_CENTER_Y,
							targetX: width,
							targetY: targetY,
							data: { variant: 'parentToSubstep' as const, spineX },
						});

						return (
					<StepToStepEdge
						key={`activity-edge-${index}`}
						{...edgeProps}
					/>
						);
					})()
				))}
			</svg>
		</div>
	);
};

const HierarchyPhaseToPhaseEdge: React.FC<{ rowRef: React.RefObject<HTMLDivElement | null>; phaseCardRef: React.RefObject<HTMLDivElement | null> }> = ({ rowRef, phaseCardRef }) => {
	const [dims, setDims] = useState<{ top: number; height: number } | null>(null);
	const width = 20;
	const centerX = width / 2;

	useEffect(() => {
		const row = rowRef.current;
		const card = phaseCardRef.current;
		if (!row || !card) return;

		const measure = () => {
			const rowRect = row.getBoundingClientRect();
			const cardRect = card.getBoundingClientRect();
			const top = cardRect.bottom - rowRect.top;
			const PHASE_ROW_GAP = 75;
			const height = (rowRect.height - top) + PHASE_ROW_GAP;
			setDims({ top, height: Math.max(height, 20) });
		};

		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(row);
		return () => observer.disconnect();
	}, [rowRef, phaseCardRef]);

	if (!dims || dims.height <= 0) return null;

	const edgeProps = createStaticEdgeProps({
		id: 'phase-to-phase',
		sourceX: centerX,
		sourceY: 0,
		targetX: centerX,
		targetY: dims.height,
		sourcePosition: Position.Bottom,
		targetPosition: Position.Top,
	});

	return (
		<div className="hidden lg:block absolute left-40" style={{ top: dims.top, width, height: dims.height }} aria-hidden="true">
			<svg width={width} height={dims.height} className="overflow-visible">
				<PhaseToPhaseEdgeComponent {...edgeProps} />
			</svg>
		</div>
	);
};

interface JourneyInfoCardProps {
	title: string;
	description?: string;
	stats: Array<{ icon: string; text: string; alt: string }>;
	color: string;
	labelPrefix: 'Phase' | 'Sub Phase' | 'Activity';
	order: number;
	onClick?: () => void;
	variant?: 'phase' | 'sub';
	badgeIcon?: string;
	status?: string;
	definitionStatus?: string;
	hasAgent?: boolean;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	onAddActivity?: () => void;
}

const JourneyInfoCard: React.FC<JourneyInfoCardProps> = ({
	title,
	description,
	stats,
	color,
	labelPrefix,
	order,
	onClick,
	variant = 'sub',
	badgeIcon,
	status,
	definitionStatus,
	colorWithOpacityFn,
	onAddActivity,
}) => {
	const sizeClass = variant === 'phase' ? 'w-full sm:w-80 h-36' : 'w-full sm:w-72 h-36';
	const [isHovered, setIsHovered] = useState(false);
	const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
	const addMenuRef = useRef<HTMLDivElement>(null);
	const addButtonRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
	const badgeTextColor = isHovered ? '#FFFFFF' : color;
	const badgeBackgroundColor = isHovered ? color : 'var(--color-bg-default)';
	const badgeBorderColor = isHovered ? color : colorWithOpacityFn(color, 0.45);

	// Determine status badge properties (matching DiagramStepNode / StepNode logic)
	const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
	const normalizedDefStatus = typeof definitionStatus === 'string' ? definitionStatus.trim().toLowerCase() : '';
	const isDraftDefinition = normalizedDefStatus === 'draft';
	const isDefinedDefinition = normalizedDefStatus === 'defined';
	const isCompleted = normalizedStatus === 'completed';
	const isInProgress = normalizedStatus === 'active' || normalizedStatus === 'running' || normalizedStatus === 'in_progress' || normalizedStatus === 'started';
	const isReady = normalizedStatus === 'ready' || normalizedStatus === 'pending';
	const isReview = normalizedStatus === 'review';
	const isUnderReview = normalizedStatus === 'under_review' || normalizedStatus === 'under review';
	const isFailed = normalizedStatus === 'failed' || (normalizedStatus.length > 0 && normalizedStatus.endsWith('_failed'));
	const hasStatusBadge =
		(isCompleted && !isFailed) ||
		(!isCompleted && isInProgress && !isFailed) ||
		(!isCompleted && !isInProgress && isReady && !isFailed) ||
		(!isCompleted && !isInProgress && isReview && !isFailed) ||
		isFailed ||
		isUnderReview;
	const BADGE_ICON_SIZE = 10;

	useEffect(() => {
		if (!isAddMenuOpen) return;

		const handleClickOutside = (event: MouseEvent) => {
			if (
				addMenuRef.current &&
				!addMenuRef.current.contains(event.target as Node) &&
				menuRef.current &&
				!menuRef.current.contains(event.target as Node)
			) {
				setIsAddMenuOpen(false);
			}
		};

		const updatePosition = () => {
			if (!addButtonRef.current) return;
			const triggerRect = addButtonRef.current.getBoundingClientRect();
			const menuWidth = 144;
			const left = Math.max(8, Math.min(triggerRect.left, window.innerWidth - menuWidth - 8));
			setMenuPosition({
				top: triggerRect.bottom + 2,
				left,
			});
		};

		const handleScrollClose = () => {
			setIsAddMenuOpen(false);
		};

		document.addEventListener('mousedown', handleClickOutside);
		updatePosition();
		window.addEventListener('scroll', handleScrollClose, true);
		window.addEventListener('resize', updatePosition);

		return () => {
			document.removeEventListener('mousedown', handleClickOutside);
			window.removeEventListener('scroll', handleScrollClose, true);
			window.removeEventListener('resize', updatePosition);
		};
	}, [isAddMenuOpen]);

	const renderStatText = (text: string, alt?: string) => {
		const match = text.match(/^(\d+)\s+(.*)$/);
		if (!match) return text;

		const [, count, label] = match;
		const normalizedLabel = label.toLowerCase();
		const shouldUseCounterStyle = ['sub-phases', 'activities', 'agents', 'sub-activities'].includes(normalizedLabel)
			|| ['sub-phases', 'activities', 'agents', 'sub-activities'].includes((alt ?? '').toLowerCase());

		if (shouldUseCounterStyle) {
			return (
				<div className="justify-start">
					<span className="text-[var(--color-text-default)] text-xs font-medium font-['Inter']">{count}</span>
					<span className="text-[var(--color-text-default)] text-xs font-normal font-['Inter']"> </span>
					<span className="text-[var(--color-text-muted)] text-xs font-normal font-['Inter']">{label}</span>
				</div>
			);
		}

		return (
			<>
				<span className="font-semibold">{count}</span>{' '}
				<span>{label}</span>
			</>
		);
	};

	return (
		<div
			className={`relative pt-3 ${sizeClass}`}
			onMouseEnter={() => setIsHovered(true)}
			onMouseLeave={() => setIsHovered(false)}
		>
			<div className="absolute top-0 left-3 z-10">
				<span
					className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium"
					style={{
						color: badgeTextColor,
						border: `1px solid ${badgeBorderColor}`,
						backgroundColor: badgeBackgroundColor,
					}}
				>
					{badgeIcon ? <ColoredIcon src={badgeIcon} alt={`${labelPrefix} icon`} color={badgeTextColor} /> : null}
					{labelPrefix} {order}
				</span>
			</div>

			{/* Status badge in top-right corner for Activity cards - matching DiagramStepNode */}
			{labelPrefix === 'Activity' && isCompleted && !isFailed && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-completed)', color: 'var(--color-white)' }}
					aria-label="Execution Completed"
				>
					<span className="journey-flow-step-node__badge-tooltip">Execution Completed</span>
					<MdCheck size={BADGE_ICON_SIZE} />
				</div>
			)}
			{labelPrefix === 'Activity' && !isCompleted && !isInProgress && !isFailed && isDraftDefinition && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-draft)', color: 'var(--color-white)' }}
					aria-label="Draft Step"
				>
					<span className="journey-flow-step-node__badge-tooltip">Draft Step</span>
					<img
						src={draftIcon}
						alt=""
						width={BADGE_ICON_SIZE}
						height={BADGE_ICON_SIZE}
						className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
					/>
				</div>
			)}
			{labelPrefix === 'Activity' && !isCompleted && !isInProgress && !isFailed && !isDraftDefinition && isDefinedDefinition && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-defined)', color: 'var(--color-white)' }}
					aria-label="Defined Step"
				>
					<span className="journey-flow-step-node__badge-tooltip">Defined Step</span>
					<img
						src={definedIcon}
						alt=""
						width={BADGE_ICON_SIZE}
						height={BADGE_ICON_SIZE}
						className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
					/>
				</div>
			)}
			{labelPrefix === 'Activity' && !isCompleted && isInProgress && !isFailed && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-in-progress)', color: 'var(--color-white)' }}
					aria-label="Execution in Progress"
				>
					<span className="journey-flow-step-node__badge-tooltip">Execution in Progress</span>
					<MdOutlineRefresh size={BADGE_ICON_SIZE} />
				</div>
			)}
			{labelPrefix === 'Activity' && !isCompleted && !isInProgress && isReady && !isFailed && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-ready)', color: 'var(--color-white)' }}
					aria-label="Ready for Execution"
				>
					<span className="journey-flow-step-node__badge-tooltip">Ready for Execution</span>
					<img
						src={readyForExecutionIcon}
						alt=""
						width={BADGE_ICON_SIZE}
						height={BADGE_ICON_SIZE}
						className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
					/>
				</div>
			)}
			{labelPrefix === 'Activity' && !isCompleted && !isInProgress && isReview && !isFailed && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-error, #dc2626)', color: 'var(--color-white)' }}
					aria-label="Agent Missing"
				>
					<span className="journey-flow-step-node__badge-tooltip">Agent Missing</span>
					<img
						src={agentIcon}
						alt=""
						width={BADGE_ICON_SIZE}
						height={BADGE_ICON_SIZE}
						className="journey-flow-step-node__badge-icon"
					/>
				</div>
			)}
			{labelPrefix === 'Activity' && isFailed && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-failed)', color: 'var(--color-white)' }}
					aria-label="Cannot Be Executed"
				>
					<span className="journey-flow-step-node__badge-tooltip">Cannot Be Executed</span>
					<img
						src={xCloseIcon}
						alt=""
						width={BADGE_ICON_SIZE}
						height={BADGE_ICON_SIZE}
						className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
					/>
				</div>
			)}
			{labelPrefix === 'Activity' && isUnderReview && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-journey-badge-under-review)', color: 'var(--color-white)' }}
					aria-label="Under Review"
				>
					<span className="journey-flow-step-node__badge-tooltip">Under Review</span>
					<img
						src={reviewIcon}
						alt=""
						width={BADGE_ICON_SIZE}
						height={BADGE_ICON_SIZE}
						className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
					/>
				</div>
			)}
			{labelPrefix === 'Activity' && !hasStatusBadge && !isDraftDefinition && !isDefinedDefinition && (
				<div
					className="journey-flow-step-node__badge"
					style={{ top: 4, right: -4, background: 'var(--color-border-default, #e5e7eb)', color: 'var(--color-text-secondary, #6b7280)' }}
					aria-label="Info"
				>
					<MdInfo size={BADGE_ICON_SIZE} />
				</div>
			)}

			<button
				type="button"
				onClick={onClick}
				className="relative w-full h-full text-left rounded-md border p-3 transition-colors hover:bg-[var(--color-bg-default)] overflow-hidden"
				style={{
					borderColor: isHovered ? color : colorWithOpacityFn(color, 0.32),
					backgroundColor: colorWithOpacityFn(color, 0.04),
				}}
			>
				<h4 className="text-sm font-semibold text-[var(--color-text-default)] leading-snug line-clamp-1">{title}</h4>
				<p className="mt-1 justify-start text-[var(--color-text-muted)] text-xs font-normal font-['Inter'] leading-4 line-clamp-2">
					{description || 'Initiate the program, define governance, and align key stakeholders...'}
				</p>

				<div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 justify-start text-[var(--color-text-muted)] text-xs font-normal font-['Inter'] leading-4">
					{stats.map(item => (
						item.text.toLowerCase() === 'yet to start' ? (
							<span key={item.text} className="inline-flex items-center gap-1.5">
								<span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-text-muted)' }} />
								<span className="justify-start text-[var(--color-text-default)] text-xs font-normal font-['Inter']">Yet to start</span>
							</span>
						) : (
							<div key={item.text} className="inline-flex items-center gap-1">
								<ColoredIcon src={item.icon} alt={item.alt} color={color} />
								{renderStatText(item.text, item.alt)}
							</div>
						)
					))}
				</div>

			</button>

			{labelPrefix === 'Activity' ? (
				<div
					ref={addMenuRef}
					className="absolute bottom-0 right-4 z-20 translate-y-1/2"
					style={{
						opacity: isHovered || isAddMenuOpen ? 1 : 0,
					}}
				>
					<button
						ref={addButtonRef}
						type="button"
						onClick={(event) => {
							event.stopPropagation();
							setIsAddMenuOpen(prev => !prev);
						}}
						className="inline-flex items-center justify-center w-8 h-8 rounded border bg-[var(--color-bg-white)] transition-opacity duration-150"
						style={{ borderColor: color }}
					>
						<ColoredIcon src={plusIcon} alt="Add" color={color} className="h-4 w-4" />
					</button>

					{isAddMenuOpen && createPortal(
						<div
							ref={menuRef}
							className="fixed w-36 h-16 bg-[var(--color-bg-default)] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-[var(--color-border-default)] p-1 z-[10000]"
							style={{ top: menuPosition.top, left: menuPosition.left }}
							onClick={(event) => event.stopPropagation()}
						>
							<div className="w-28 h-14 justify-start pl-2">
								<button
									type="button"
									onClick={(event) => {
										event.stopPropagation();
										setIsAddMenuOpen(false);
										onAddActivity?.();
									}}
									className="text-[var(--color-text-default)] text-xs font-normal font-['Graphik'] leading-7"
								>
									Add Activity
								</button>
								<div className="text-[var(--color-text-muted)] text-xs font-medium font-['Graphik'] leading-7">Add Sub-Activity</div>
							</div>
						</div>,
						document.body
					)}
				</div>
			) : null}
		</div>
	);
};

interface ActivityCardData {
	id: string;
	title: string;
	description?: string;
	subActivityCount: number;
	status?: string;
	definitionStatus?: string;
	hasAgent?: boolean;
	onClick?: () => void;
}

const NewActivityDraftCard: React.FC<{
	order: number;
	color: string;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	onSave: (title: string, description: string) => void;
	onCancel: () => void;
}> = ({ order: _order, color, colorWithOpacityFn, onSave, onCancel }) => {
	const [title, setTitle] = useState('Capacity Validation Check');
	const [description, setDescription] = useState('Ensures tasks or workflows do not exceed available system');
	const titleInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		titleInputRef.current?.focus();
		titleInputRef.current?.select();
	}, []);

	return (
		<div className="relative pt-3 w-full sm:w-72 h-36">
			<div className="absolute top-0 left-3 z-10">
				<span
					className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium"
					style={{
						color: color,
						border: `1px solid ${color}`,
						backgroundColor: 'var(--color-bg-default)',
					}}
				>
					New Activity
				</span>
			</div>

			<div
				className="relative w-full h-full rounded-md border p-3 pt-5"
				style={{
					borderColor: color,
					backgroundColor: colorWithOpacityFn(color, 0.04),
				}}
			>
				<input
					ref={titleInputRef}
					type="text"
					value={title}
					onChange={(event) => setTitle(event.target.value)}
					className="w-full h-7 rounded border border-[var(--color-border-default)] bg-transparent px-2 text-[var(--color-text-default)] text-xs font-normal font-['Inter'] leading-4 outline-none"
				/>
				<textarea
					value={description}
					onChange={(event) => setDescription(event.target.value)}
					className="mt-2 w-full h-10 resize-none rounded border border-[var(--color-border-default)] bg-transparent px-2 py-1 text-[var(--color-text-muted)] text-xs font-normal font-['Inter'] leading-4 outline-none"
				/>
			</div>

			<div className="absolute bottom-0 right-4 z-20 translate-y-1/2">
				<AppTooltip content="Save Activity">
					<button
						type="button"
						onClick={() => onSave(title.trim(), description.trim())}
						className="inline-flex items-center justify-center w-8 h-8 rounded border bg-[var(--color-bg-white)]"
						style={{ borderColor: color }}
					>
						<svg width="18" height="18" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
							<path d="M4.5 10L8.5 14L15.5 6.5" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
						</svg>
					</button>
				</AppTooltip>
			</div>
			<AppTooltip content="Cancel">
				<button
					type="button"
					onClick={onCancel}
					className="absolute top-1 right-1 text-xs text-[var(--color-text-muted)]"
				>
					x
				</button>
			</AppTooltip>
		</div>
	);
};

interface PhaseRowProps {
	phase: StrategyFlowPhase;
	phaseIndex: number;
	totalPhases: number;
	color: string;
	onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
	onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	liveStatusByStepId: Map<string, string>;
}

const PhaseRow: React.FC<PhaseRowProps> = ({ phase, phaseIndex, totalPhases, color, onStepClick, onSubStepClick, colorWithOpacityFn, liveStatusByStepId }) => {
	const rowRef = useRef<HTMLDivElement>(null);
	const phaseCardRef = useRef<HTMLDivElement>(null);
	const firstSubPhase = phase.subPhases?.[0];
	const [localActivities, setLocalActivities] = useState<ActivityCardData[]>([]);
	const [draftAnchorIndex, setDraftAnchorIndex] = useState<number | null>(null);
	const [draftSeed, setDraftSeed] = useState(0);

	const baseActivityCards = useMemo<ActivityCardData[]>(() => {
		const steps = firstSubPhase?.steps ?? [];
		const cards = steps.flatMap(step => {
			const subSteps = step.subSteps ?? [];
			if (step.stepType === 'container' && subSteps.length > 0) {
				return subSteps.map(subStep => ({
					id: subStep.id,
					title: subStep.title,
					description: subStep.description ?? step.description,
					subActivityCount: 0,
					status: liveStatusByStepId.get(subStep.id) ?? subStep.status,
					definitionStatus: (subStep as Record<string, unknown>).definition_status as string | undefined ?? (subStep as Record<string, unknown>).definitionStatus as string | undefined,
					hasAgent: Boolean(subStep.agent?.name),
					onClick: () => onSubStepClick?.(subStep, step),
				}));
			}

			return [{
				id: step.id,
				title: step.title,
				description: step.description,
				subActivityCount: step.subSteps?.length ?? 0,
				status: liveStatusByStepId.get(step.id) ?? step.status,
				definitionStatus: (step as Record<string, unknown>).definition_status as string | undefined ?? (step as Record<string, unknown>).definitionStatus as string | undefined,
				hasAgent: Boolean(step.agent?.name),
				onClick: () => onStepClick?.(step, firstSubPhase as StrategyFlowSubPhase, phase),
			}];
		});

		return cards;
	}, [firstSubPhase, onStepClick, onSubStepClick, phase, liveStatusByStepId]);

	useEffect(() => {
		setLocalActivities(baseActivityCards);
		setDraftAnchorIndex(null);
	}, [baseActivityCards]);

	const handleOpenAddActivityDraft = useCallback((anchorIndex: number) => {
		setDraftAnchorIndex(anchorIndex);
		setDraftSeed(prev => prev + 1);
	}, []);

	const handleSaveDraftActivity = useCallback((draftTitle: string, draftDescription: string) => {
		const newActivity: ActivityCardData = {
			id: `new-activity-${Date.now()}`,
			title: draftTitle || 'Capacity Validation Check',
			description: draftDescription || 'Ensures tasks or workflows do not exceed available system',
			subActivityCount: 0,
			status: 'not_started',
		};

		setLocalActivities(prev => {
			const insertAt = draftAnchorIndex === null ? prev.length : Math.min(prev.length, draftAnchorIndex + 1);
			const next = [...prev];
			next.splice(insertAt, 0, newActivity);
			return next;
		});

		setDraftAnchorIndex(null);
	}, [draftAnchorIndex]);

	const activityCount = (localActivities.length > 0 ? localActivities.length : 1) + (draftAnchorIndex !== null ? 1 : 0);
	const baseSubPhaseActivityCount = firstSubPhase?.steps?.reduce((sum, step) => sum + getActivityCountForStep(step), 0) ?? 0;
	const addedActivitiesCount = Math.max(0, localActivities.length - baseActivityCards.length);
	const subPhaseActivityCount = baseSubPhaseActivityCount + addedActivitiesCount;
	const phaseActivityCount = countActivities(phase) + addedActivitiesCount;
	const subPhaseStatusText = firstSubPhase?.status === 'active' ? 'In Progress' :
		firstSubPhase?.status === 'completed' ? 'Completed' : 'Yet to start';
	const phaseStatusText = phase.status === 'active' ? 'In Progress' :
		phase.status === 'completed' ? 'Completed' : 'Yet to start';

	return (
		<div ref={rowRef} className="relative">
			<div className="flex flex-col lg:flex-row items-start gap-4 lg:gap-0">
				<div ref={phaseCardRef}>
					<JourneyInfoCard
						title={phase.title}
						description={phase.description}
						color={color}
						variant="phase"
						labelPrefix="Phase"
						badgeIcon={layersIcon}
						colorWithOpacityFn={colorWithOpacityFn}
						order={phase.order}
						stats={[
							{ icon: rowsIcon, alt: 'Sub-Phases', text: `${String(phase.subPhases?.length ?? 0).padStart(2, '0')} Sub-Phases` },
							{ icon: gitMergeIcon, alt: 'Activities', text: `${String(phaseActivityCount).padStart(2, '0')} Activities` },
							{ icon: botIcon, alt: 'Agents', text: `${countAgents(phase)} Agents` },
						]}
					/>
				</div>

				<PhaseToSubPhaseEdge />

				<JourneyInfoCard
					title={firstSubPhase?.title ?? phase.title}
					description={firstSubPhase?.description ?? phase.description}
					color={color}
					variant="sub"
					labelPrefix="Sub Phase"
					colorWithOpacityFn={colorWithOpacityFn}
					order={firstSubPhase?.order ?? 1}
					stats={[
						{ icon: gitMergeIcon, alt: 'Activities', text: `${String(subPhaseActivityCount)} Activities` },
					{ icon: rowsIcon, alt: 'Status', text: subPhaseStatusText },
					]}
				/>

				<SubPhaseToActivityEdges count={activityCount} />

				<div className="flex flex-col gap-3 shrink-0">
					{localActivities.length > 0 ? (
						localActivities.map((activity, activityIndex) => (
							<React.Fragment key={activity.id}>
								<JourneyInfoCard
									title={activity.title}
									description={activity.description}
									color={color}
									variant="sub"
									labelPrefix="Activity"
									status={activity.status}
									definitionStatus={activity.definitionStatus}
									hasAgent={activity.hasAgent}
									colorWithOpacityFn={colorWithOpacityFn}
									order={activityIndex + 1}
									onClick={activity.onClick}
									onAddActivity={() => handleOpenAddActivityDraft(activityIndex)}
									stats={[
										...(activity.subActivityCount > 0
											? [{ icon: gitMergeIcon, alt: 'Sub-Activities', text: `${String(activity.subActivityCount)} Sub-Activities` }]
											: []),
										{ icon: rowsIcon, alt: 'Status', text: activity.status === 'active' || activity.status === 'running' ? 'In Progress' : activity.status === 'completed' ? 'Completed' : 'Yet to start' },
									]}
								/>
								{draftAnchorIndex === activityIndex ? (
									<NewActivityDraftCard
										key={`activity-draft-${draftSeed}`}
										order={activityIndex + 2}
										color={color}
										colorWithOpacityFn={colorWithOpacityFn}
										onSave={handleSaveDraftActivity}
										onCancel={() => setDraftAnchorIndex(null)}
									/>
								) : null}
							</React.Fragment>
						))
					) : (
						<>
							<JourneyInfoCard
								title={phase.title}
								description={phase.description}
								color={color}
								variant="sub"
								labelPrefix="Activity"
								status={phase.status}
								colorWithOpacityFn={colorWithOpacityFn}
								order={1}
								onAddActivity={() => handleOpenAddActivityDraft(0)}
								stats={[
									{ icon: rowsIcon, alt: 'Status', text: phaseStatusText },
								]}
							/>
							{draftAnchorIndex !== null ? (
								<NewActivityDraftCard
									key={`activity-draft-empty-${draftSeed}`}
									order={2}
									color={color}
									colorWithOpacityFn={colorWithOpacityFn}
									onSave={handleSaveDraftActivity}
									onCancel={() => setDraftAnchorIndex(null)}
								/>
							) : null}
						</>
					)}
				</div>
			</div>

			{phaseIndex < totalPhases - 1 && <HierarchyPhaseToPhaseEdge rowRef={rowRef} phaseCardRef={phaseCardRef} />}
		</div>
	);
};

const HierarchicalJourneyFlowMode: React.FC<HierarchicalJourneyFlowModeProps> = ({
	document,
	onStepClick,
	onSubStepClick,
	onExitMode,
	getPhaseColor,
	colorWithOpacity,
}) => {
	const phases = useMemo(() => document.phases ?? [], [document.phases]);

	// Subscribe to live execution status from the step progress store
	const { completedSteps, failedSteps, currentStartedStepKey } = useStepProgress();

	// Build a map from step/subStep ID → live execution status
	// Replicates the same step-N numbering used by strategyFlowToDiagramFlow
	const liveStatusByStepId = useMemo(() => {
		const completedSet = new Set(completedSteps);
		const failedSet = new Set(failedSteps);
		const statusMap = new Map<string, string>();
		let globalStepIndex = 0;

		for (const phase of phases) {
			for (const subPhase of phase.subPhases ?? []) {
				for (const step of (subPhase.steps ?? []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
					globalStepIndex++;
					const stepKey = `step-${globalStepIndex}`;
					const subSteps = step.subSteps ?? [];
					const isContainer = step.stepType === 'container' && subSteps.length > 0;

					if (!isContainer) {
						if (failedSet.has(stepKey)) {
							statusMap.set(step.id, 'failed');
						} else if (currentStartedStepKey === stepKey) {
							statusMap.set(step.id, 'active');
						} else if (completedSet.has(stepKey)) {
							statusMap.set(step.id, 'completed');
						}
					}

					if (isContainer) {
						for (const subStep of subSteps) {
							globalStepIndex++;
							const childKey = `step-${globalStepIndex}`;
							if (failedSet.has(childKey)) {
								statusMap.set(subStep.id, 'failed');
							} else if (currentStartedStepKey === childKey) {
								statusMap.set(subStep.id, 'active');
							} else if (completedSet.has(childKey)) {
								statusMap.set(subStep.id, 'completed');
							}
						}
					}
				}
			}
		}

		return statusMap;
	}, [phases, completedSteps, failedSteps, currentStartedStepKey]);

	// View options state
	const [isViewOptionsOpen, setIsViewOptionsOpen] = useState(false);
	const [workflowView, setWorkflowView] = useState<WorkflowView>('focus');
	const [dependencyView, setDependencyView] = useState<DependencyView>('flow');
	const viewOptionsButtonRef = useRef<HTMLButtonElement>(null);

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

	return (
		<div className="flex flex-col flex-1 min-h-0 relative bg-[var(--color-bg-subtle)]">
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
					className="origin-top-left transition-transform duration-200 p-6"
					style={{
						transform: `scale(${zoomLevel / 100})`,
						transformOrigin: 'top left',
						width: `${10000 / zoomLevel}%`,
					}}
				>
					<div className="flex flex-col gap-16 pb-24">
						{phases.map((phase, phaseIndex) => (
							<PhaseRow
								key={phase.id}
								phase={phase}
								phaseIndex={phaseIndex}
								totalPhases={phases.length}
								color={getPhaseColor(phaseIndex)}
								onStepClick={onStepClick}
								onSubStepClick={onSubStepClick}
								colorWithOpacityFn={colorWithOpacity}
								liveStatusByStepId={liveStatusByStepId}
							/>
						))}
					</div>
				</div>
			</div>

			<div className="absolute bottom-6 left-6 flex items-center gap-2">
				<div className="flex items-center bg-[var(--color-bg-default)] border border-[var(--color-border-default)] rounded-xl">
					<AppTooltip content="Zoom Out">
						<button
							onClick={handleZoomOut}
							disabled={zoomLevel <= MIN_ZOOM}
							className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
						>
							<img src={img('journey-zoom-out.svg')} alt="Zoom Out" className="w-6 h-6" />
						</button>
					</AppTooltip>

					<AppTooltip content="Zoom In">
						<button
							onClick={handleZoomIn}
							disabled={zoomLevel >= MAX_ZOOM}
							className="p-2.5 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
						>
							<img src={img('journey-zoom-in.svg')} alt="Zoom In" className="w-6 h-6" />
						</button>
					</AppTooltip>

					<AppTooltip content="Fit to View">
						<button
							onClick={handleFitView}
							className="p-2.5 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors"
						>
							<img src={img('journey-maximise.svg')} alt="Fit to View" className="w-6 h-6" />
						</button>
					</AppTooltip>

					<AppTooltip content="Pan">
						<button className="p-2.5 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors">
							<img src={img('journey-move.svg')} alt="Pan" className="w-6 h-6" />
						</button>
					</AppTooltip>
				</div>

				<div className="flex items-center bg-[var(--color-bg-default)] border border-[var(--color-border-default)] rounded-xl">
					<AppTooltip content="View Options">
						<button 
							ref={viewOptionsButtonRef}
							onClick={() => setIsViewOptionsOpen(!isViewOptionsOpen)}
							className="p-2.5 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors" 
						>
							<img src={img('journey-sliders.svg')} alt="View Options" className="w-6 h-6" />
						</button>
					</AppTooltip>
				</div>

				{/* View Options Dropdown */}
				<ViewOptionsDropdown
					isOpen={isViewOptionsOpen}
					onClose={() => setIsViewOptionsOpen(false)}
					triggerRef={viewOptionsButtonRef}
					workflowView={workflowView}
					dependencyView={dependencyView}
					onWorkflowViewChange={setWorkflowView}
					onDependencyViewChange={setDependencyView}
					onSectionClick={() => onExitMode?.()}
				/>

				<div className="flex items-center bg-[var(--color-bg-default)] border border-[var(--color-border-default)] rounded-xl">
					<AppTooltip content="Refresh">
						<button
							onClick={onExitMode}
							className="p-2 rounded-lg hover:bg-[var(--color-bg-subtle)] transition-colors"
						>
							<img src={img('journey-info-corner.svg')} alt="Refresh" className="w-6 h-6" />
						</button>
					</AppTooltip>
				</div>
			</div>
		</div>
	);
};

export default HierarchicalJourneyFlowMode;
