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
import agentIcon from '../../icons/agent.svg';
import definedIcon from '../../icons/defined.svg';
import draftIcon from '../../icons/edit-02.svg';
import gitMergeIcon from '../../icons/git-merge.svg';
import plusIcon from '../../icons/plus.svg';
import readyForExecutionIcon from '../../icons/ready-for-execution.svg';
import reviewIcon from '../../icons/review.svg';
import rowsIcon from '../../icons/rows-01.svg';
import xCloseIcon from '../../icons/x-close.svg';
import AppTooltip from '../AppTooltip';
import { img } from '../../utils/assets';
import type { JourneyExecutionTimingResponse } from '../../api/session-api';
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

const JOURNEY_PHASE_ICON = img('journey-phase.svg');
const JOURNEY_SUBPHASE_ICON = img('journey-subphase.svg');
const JOURNEY_HIERARCHY_ICON = img('journey-hierarchy.svg');
const JOURNEY_AGENTS_ICON = img('journey-agents.svg');

const normalizeExecutionStatus = (status?: string): string =>
	typeof status === 'string' ? status.trim().toLowerCase() : '';

const isCompletedExecutionStatus = (status?: string): boolean => {
	const normalizedStatus = normalizeExecutionStatus(status);
	return normalizedStatus === 'completed' || normalizedStatus === 'execution_completed' || normalizedStatus === 'journey_completed';
};

const isInProgressExecutionStatus = (status?: string): boolean => {
	const normalizedStatus = normalizeExecutionStatus(status);
	return (
		normalizedStatus === 'active' ||
		normalizedStatus === 'running' ||
		normalizedStatus === 'in_progress' ||
		normalizedStatus === 'started' ||
		normalizedStatus === 'execution_started' ||
		normalizedStatus === 'journey_started'
	);
};

const isFailedExecutionStatus = (status?: string): boolean => {
	const normalizedStatus = normalizeExecutionStatus(status);
	// Mirrors the `isFailed` predicate inside JourneyInfoCard so the
	// stat row and the corner badge agree on what counts as a failed
	// step (e.g. plain "failed" plus suffix variants like
	// "execution_failed", "agent_failed", etc.).
	return (
		normalizedStatus === 'failed' ||
		(normalizedStatus.length > 0 && normalizedStatus.endsWith('_failed'))
	);
};

const isReadyExecutionStatus = (status?: string): boolean => {
	const normalizedStatus = normalizeExecutionStatus(status);
	return normalizedStatus === 'ready' || normalizedStatus === 'pending';
};

// Canonical activity-status labels — match the corner badges rendered
// in JourneyInfoCard / DiagramStepNode / StepNode so the bottom stat
// row of an Activity card never disagrees with the badge in its
// top-right corner. Returning "Yet to start" preserves the existing
// gray-dot styling in JourneyInfoCard for the unknown-status fallback.
const resolveActivityStatusLabel = (status?: string): string => {
	if (isCompletedExecutionStatus(status)) return 'Execution Completed';
	if (isFailedExecutionStatus(status)) return 'Cannot Be Executed';
	if (isInProgressExecutionStatus(status)) return 'Execution in Progress';
	if (isReadyExecutionStatus(status)) return 'Ready for Execution';
	return 'Yet to start';
};

// Inline glyph config for a status stat-row entry. Mirrors the
// top-right corner badges on Activity cards (see lines 776–876 in
// this file and the matching badge code in DiagramStepNode /
// StepNode / HierarchicalJourneyFlowView) so a card's stat row and
// its corner badge always show the same icon family in the same
// colour. Returning `null` falls through to the existing default
// rendering — used for "Yet to start" (the unknown-state fallback,
// rendered as the gray muted dot) and for non-status stats like
// "Activities" / "Sub-Activities" / "Agents".
type StatusGlyphConfig = {
	kind: 'check' | 'refresh' | 'svg';
	color: string;
	src?: string;
};

const getStatusGlyphConfig = (label: string): StatusGlyphConfig | null => {
	switch (label) {
		case 'Execution Completed':
			return {
				kind: 'check',
				color: 'var(--color-journey-badge-completed)',
			};
		case 'Execution in Progress':
			return {
				kind: 'refresh',
				color: 'var(--color-journey-badge-in-progress)',
			};
		case 'Ready for Execution':
			return {
				kind: 'svg',
				src: readyForExecutionIcon,
				color: 'var(--color-journey-badge-ready)',
			};
		case 'Cannot Be Executed':
			return {
				kind: 'svg',
				src: xCloseIcon,
				color: 'var(--color-journey-badge-failed)',
			};
		default:
			return null;
	}
};

// Aggregate child-activity statuses into a single sub-phase label so
// the sub-phase card mirrors the granular state of its constituent
// steps instead of showing a generic "Yet to start" whenever the
// sub-phase's own backend status is missing or raw.
//
// Precedence (highest first):
//   1. The sub-phase's own status if it already maps to a non-default
//      label — backend rolls execution state up here on hydrate.
//   2. Any child failed → "Cannot Be Executed" (a single failure
//      surfaces, even amongst completed/in-progress siblings).
//   3. Any child in-progress → "Execution in Progress".
//   4. Any child ready/pending → "Ready for Execution" (covers the
//      common partial-completion case where some steps have run and
//      the next ones are waiting).
//   5. Every child completed → "Execution Completed".
//   6. Otherwise → "Yet to start".
const resolveSubPhaseStatusLabel = (
	subPhaseStatus: string | undefined,
	childActivityStatuses: ReadonlyArray<string | undefined>,
): string => {
	const ownLabel = resolveActivityStatusLabel(subPhaseStatus);
	if (ownLabel !== 'Yet to start') return ownLabel;
	if (childActivityStatuses.length === 0) return 'Yet to start';

	if (childActivityStatuses.some(isFailedExecutionStatus))
		return 'Cannot Be Executed';
	if (childActivityStatuses.some(isInProgressExecutionStatus))
		return 'Execution in Progress';
	if (childActivityStatuses.some(isReadyExecutionStatus))
		return 'Ready for Execution';
	if (childActivityStatuses.every(isCompletedExecutionStatus))
		return 'Execution Completed';
	return 'Yet to start';
};

function rectanglesIntersect(
	rect1: { left: number; right: number; top: number; bottom: number },
	rect2: DOMRect,
): boolean {
	return !(
		rect1.right < rect2.left ||
		rect1.left > rect2.right ||
		rect1.bottom < rect2.top ||
		rect1.top > rect2.bottom
	);
}

interface HierarchicalJourneyFlowModeProps {
	document: StrategyFlowDocumentV3;
	journeyId?: string;
	journeyTiming?: JourneyExecutionTimingResponse | null;
	onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
	onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
	onAddStep?: (
		subPhase: StrategyFlowSubPhase,
		phase: StrategyFlowPhase,
		anchorStep: StrategyFlowStep,
		title: string,
		description: string,
	) => Promise<void>;
	onExitMode?: () => void;
	getPhaseColor: (phaseIndex: number) => string;
	colorWithOpacity: (hexColor: string, opacity: number) => string;
	fitViewRequest?: number;
	isPanModeActive?: boolean;
	onTogglePanMode?: () => void;
	isCollapsedAll?: boolean;
	zoomLevel?: number;
	onSelectedActivityCountChange?: (count: number) => void;
	onSelectedActivityIdsChange?: (stepIds: string[]) => void;
}

interface DragPanState {
	pointerId: number;
	startX: number;
	startY: number;
	scrollLeft: number;
	scrollTop: number;
}

const CARD_HEIGHT = 144;
const CARD_TOP_BADGE_SPACE = 12;
const CARD_TOTAL_HEIGHT = CARD_HEIGHT + CARD_TOP_BADGE_SPACE;
const CARD_STACK_GAP = 12;
const CARD_CENTER_Y = CARD_TOP_BADGE_SPACE + CARD_HEIGHT / 2;
const SUBPHASE_LANE_GAP = 32;

function useDragToPan(
	containerRef: React.RefObject<HTMLDivElement>,
	isEnabled: boolean,
): { isDragging: boolean; overlayProps: React.HTMLAttributes<HTMLDivElement> } {
	const dragStateRef = useRef<DragPanState | null>(null);
	const [isDragging, setIsDragging] = useState(false);

	useEffect(() => {
		if (typeof document === 'undefined') {
			return;
		}

		const nextCursor = isDragging ? 'grabbing' : '';
		const previousBodyCursor = document.body.style.cursor;
		const previousDocumentCursor = document.documentElement.style.cursor;

		document.body.style.cursor = nextCursor;
		document.documentElement.style.cursor = nextCursor;

		return () => {
			document.body.style.cursor = previousBodyCursor;
			document.documentElement.style.cursor = previousDocumentCursor;
		};
	}, [isDragging, isEnabled]);

	const endDrag = useCallback((target?: EventTarget | null, pointerId?: number) => {
		if (
			target instanceof Element &&
			typeof pointerId === 'number' &&
			target.hasPointerCapture(pointerId)
		) {
			target.releasePointerCapture(pointerId);
		}

		dragStateRef.current = null;
		setIsDragging(false);
	}, []);

	useEffect(() => {
		if (isEnabled) {
			return;
		}

		dragStateRef.current = null;
		setIsDragging(false);
	}, [isEnabled]);

	const onPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
		if (!isEnabled || event.button !== 0 || !containerRef.current) {
			return;
		}

		dragStateRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			scrollLeft: containerRef.current.scrollLeft,
			scrollTop: containerRef.current.scrollTop,
		};
		setIsDragging(true);
		event.currentTarget.setPointerCapture(event.pointerId);
		event.preventDefault();
	}, [containerRef, isEnabled]);

	const onPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
		const dragState = dragStateRef.current;
		if (!isEnabled || !containerRef.current || !dragState || dragState.pointerId !== event.pointerId) {
			return;
		}

		const deltaX = event.clientX - dragState.startX;
		const deltaY = event.clientY - dragState.startY;

		containerRef.current.scrollLeft = dragState.scrollLeft - deltaX;
		containerRef.current.scrollTop = dragState.scrollTop - deltaY;
		event.preventDefault();
	}, [containerRef, isEnabled]);

	const onPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
		endDrag(event.currentTarget, event.pointerId);
	}, [endDrag]);

	const onPointerCancel = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
		endDrag(event.currentTarget, event.pointerId);
	}, [endDrag]);

	return {
		isDragging,
		overlayProps: {
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel,
		},
	};
}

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

const ColoredIcon: React.FC<{ src: string; alt: string; color: string; className?: string; mode?: 'filter' | 'mask' }> = ({
	src,
	alt,
	color,
	className = 'h-3.5 w-3.5',
	mode = 'filter',
}) => {
	if (mode === 'mask') {
		return (
			<span
				role="img"
				aria-label={alt}
				className={`inline-block shrink-0 ${className}`}
				style={{
					backgroundColor: color,
					maskImage: `url(${src})`,
					WebkitMaskImage: `url(${src})`,
					maskRepeat: 'no-repeat',
					WebkitMaskRepeat: 'no-repeat',
					maskPosition: 'center',
					WebkitMaskPosition: 'center',
					maskSize: 'contain',
					WebkitMaskSize: 'contain',
					transition: 'background-color 0.2s ease-in-out',
				}}
			/>
		);
	}

	return (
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
};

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

const PhaseToSubPhaseEdges: React.FC<{ count: number; targetYs?: number[] }> = ({ count, targetYs }) => {
	const safeCount = Math.max(1, count);
	const width = 64;
	const spineX = 24;

	const fallbackTargets = Array.from({ length: safeCount }).map((_, index) => (
		CARD_CENTER_Y + index * (CARD_TOTAL_HEIGHT + SUBPHASE_LANE_GAP)
	));
	const targets = targetYs && targetYs.length === safeCount ? targetYs : fallbackTargets;
	const maxTargetY = targets.length > 0 ? Math.max(...targets) : CARD_CENTER_Y;
	const height = Math.max(safeCount * CARD_TOTAL_HEIGHT, maxTargetY + CARD_CENTER_Y);

	return (
		<div className="hidden lg:block relative shrink-0" style={{ width, height }} aria-hidden="true">
			<svg width={width} height={height} className="absolute inset-0 overflow-visible">
				{targets.map((targetY, index) => {
					const edgeProps = createStaticEdgeProps({
						id: `phase-subphase-${index}`,
						sourceX: 0,
						sourceY: CARD_CENTER_Y,
						targetX: width,
						targetY: targetY,
						data: { variant: 'parentToSubstep' as const, spineX },
					});

					return <StepToStepEdge key={`phase-subphase-edge-${index}`} {...edgeProps} />;
				})}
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
	const [dims, setDims] = useState<{ top: number; height: number; left: number } | null>(null);
	const width = 20;
	const centerX = width / 2;

	useEffect(() => {
		const row = rowRef.current;
		const card = phaseCardRef.current;
		if (!row || !card) return;

		const measure = () => {
			// Use offset values — these are in unscaled layout space so zoom has no effect.
			const cardBottomOffset = card.offsetTop + card.offsetHeight;
			const rowHeight = row.offsetHeight;

			// Gap to next sibling row: difference between next sibling's offsetTop and this row's bottom.
			const nextSibling = row.nextElementSibling as HTMLElement | null;
			const gapToNext = nextSibling
				? nextSibling.offsetTop - (row.offsetTop + rowHeight)
				: 64;
			const phaseRowGap = Number.isFinite(gapToNext) && gapToNext > 0 ? gapToNext : 32;

			const top = cardBottomOffset;
			const height = (rowHeight - cardBottomOffset) + phaseRowGap;
			const left = card.offsetLeft + Math.floor(card.offsetWidth / 2) - Math.floor(width / 2);
			setDims({ top, height: Math.max(height, 20), left });
		};

		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(row);
		if (card.parentElement) observer.observe(card.parentElement);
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
		<div className="hidden lg:block absolute" style={{ top: dims.top, left: dims.left, width, height: dims.height }} aria-hidden="true">
			<svg width={width} height={dims.height} className="overflow-visible">
				<PhaseToPhaseEdgeComponent {...edgeProps} />
			</svg>
		</div>
	);
};

interface JourneyInfoCardProps {
	title: string;
	description?: string;
	journeyId?: string;
	journeyTiming?: JourneyExecutionTimingResponse | null;
	stats: Array<{ icon: string; text: string; alt: string }>;
	color: string;
	labelPrefix: 'Phase' | 'Sub Phase' | 'Activity';
	order: number;
	onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
	variant?: 'phase' | 'sub';
	badgeIcon?: string;
	status?: string;
	definitionStatus?: string;
	hasAgent?: boolean;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	onAddActivity?: () => void;
	isSelected?: boolean;
	isInSelectionGroup?: boolean;
}

const JourneyInfoCard: React.FC<JourneyInfoCardProps> = ({
	title,
	description,
	journeyId,
	journeyTiming: _journeyTiming,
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
	isSelected = false,
	isInSelectionGroup: _isInSelectionGroup = false,
}) => {
	const sizeClass = variant === 'phase' ? 'w-full sm:w-80 h-36' : 'w-full sm:w-72 h-36';
	const [isHovered, setIsHovered] = useState(false);
	const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
	const addMenuRef = useRef<HTMLDivElement>(null);
	const addButtonRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
	const isCardActive = isHovered || isSelected;
	const badgeTextColor = isCardActive ? '#FFFFFF' : color;
	const badgeBackgroundColor = isCardActive ? color : 'var(--color-bg-default)';
	const badgeBorderColor = isCardActive ? color : colorWithOpacityFn(color, 0.45);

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
					{badgeIcon ? (
						<ColoredIcon
							src={badgeIcon}
							alt={`${labelPrefix} icon`}
							color={badgeTextColor}
							mode="filter"
						/>
					) : null}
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
				onClick={(e) => onClick?.(e)}
				className="relative w-full h-full text-left rounded-md border p-3 transition-colors hover:bg-[var(--color-bg-default)] overflow-hidden"
				style={{
					borderColor: isSelected ? '#409EFF' : (isHovered ? color : colorWithOpacityFn(color, 0.32)),
					borderWidth: isSelected ? 2 : 1,
					backgroundColor: isSelected
						? 'color-mix(in srgb, #409EFF 12%, var(--color-bg-default))'
						: colorWithOpacityFn(color, 0.04),
				}}
			>
				<h4 className="text-sm font-semibold text-[var(--color-text-default)] leading-snug line-clamp-1">{title}</h4>
				<p className="mt-1 justify-start text-[var(--color-text-muted)] text-xs font-normal font-['Inter'] leading-4 line-clamp-2">
					{description || 'Initiate the program, define governance, and align key stakeholders...'}
				</p>

				<div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 justify-start text-[var(--color-text-muted)] text-xs font-normal font-['Inter'] leading-4">
					{stats.map(item => {
						// "Yet to start" — the unknown-state fallback. Keep the
						// existing muted gray dot since there is no canonical
						// step icon for "no status".
						if (item.text.toLowerCase() === 'yet to start') {
							return (
								<span key={item.text} className="inline-flex items-center gap-1.5">
									<span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-text-muted)' }} />
									<span className="justify-start text-[var(--color-text-default)] text-xs font-normal font-['Inter']">Yet to start</span>
								</span>
							);
						}

						// Status stat with a concrete state — render the same
						// icon used by the step's corner badge, tinted with the
						// matching badge colour, so the stat row mirrors the
						// step status visually instead of showing a generic
						// rows icon.
						const statusGlyph = item.alt === 'Status' ? getStatusGlyphConfig(item.text) : null;
						if (statusGlyph) {
							return (
								<span key={item.text} className="inline-flex items-center gap-1.5">
									{statusGlyph.kind === 'check' ? (
										<MdCheck size={14} style={{ color: statusGlyph.color }} className="shrink-0" />
									) : statusGlyph.kind === 'refresh' ? (
										<MdOutlineRefresh size={14} style={{ color: statusGlyph.color }} className="shrink-0" />
									) : (
										<ColoredIcon
											src={statusGlyph.src!}
											alt={item.alt}
											color={statusGlyph.color}
											mode="mask"
										/>
									)}
									<span className="justify-start text-[var(--color-text-default)] text-xs font-normal font-['Inter']">{item.text}</span>
								</span>
							);
						}

						// Default: counts and other non-status stats keep the
						// phase-coloured generic icon.
						return (
							<div key={item.text} className="inline-flex items-center gap-1">
								<ColoredIcon src={item.icon} alt={item.alt} color={color} />
								{renderStatText(item.text, item.alt)}
							</div>
						);
					})}
				</div>

			</button>



			{labelPrefix === 'Activity' ? (
				<div
					ref={addMenuRef}
					className={`absolute bottom-0 z-20 translate-y-1/2 ${journeyId ? 'right-44' : 'right-4'}`}
					style={{
						opacity: isHovered || isAddMenuOpen || isSelected ? 1 : 0,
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
	renderKey: string;
	title: string;
	description?: string;
	subActivityCount: number;
	status?: string;
	definitionStatus?: string;
	hasAgent?: boolean;
	onClick?: () => void;
}

interface ActivitySelectionGroup {
	activities: ActivityCardData[];
	isSelected: boolean;
	startIndex: number;
}

interface SubPhaseLaneProps {
	phase: StrategyFlowPhase;
	subPhase: StrategyFlowSubPhase;
	journeyId?: string;
	journeyTiming?: JourneyExecutionTimingResponse | null;
	color: string;
	onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
	onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
	onAddStep?: (
		subPhase: StrategyFlowSubPhase,
		phase: StrategyFlowPhase,
		anchorStep: StrategyFlowStep,
		title: string,
		description: string,
	) => Promise<void>;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	liveStatusByStepId: Map<string, string>;
	stepDescriptionById: Map<string, string>;
	laneRef?: (node: HTMLDivElement | null) => void;
	onSelectionChange?: (subPhaseId: string, selectedIds: Set<string>) => void;
}

const NewActivityDraftCard: React.FC<{
	order: number;
	color: string;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	onSave: (title: string, description: string) => void;
	onCancel: () => void;
}> = ({ order: _order, color, colorWithOpacityFn, onSave, onCancel }) => {
	const [title, setTitle] = useState('');
	const [description, setDescription] = useState('');
	const titleInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		titleInputRef.current?.focus();
		titleInputRef.current?.select();
	}, []);

	return (
		<div className="relative pt-3 pb-6 w-72 min-h-[156px]">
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
				className="relative w-full rounded-md border p-3 pt-5"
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

			<div className="absolute bottom-3 right-4 z-20">
				<AppTooltip content="Save Activity">
					<button
						type="button"
						onClick={() => onSave(title.trim(), description.trim())}
						className="inline-flex items-center justify-center w-6 h-6 rounded border bg-[var(--color-bg-white)]"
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

const SubPhaseLane: React.FC<SubPhaseLaneProps> = ({
	phase,
	subPhase,
	journeyId,
	journeyTiming,
	color,
	onStepClick,
	onSubStepClick,
	onAddStep,
	colorWithOpacityFn,
	liveStatusByStepId,
	stepDescriptionById,
	laneRef,
	onSelectionChange,
}) => {
	const [localActivities, setLocalActivities] = useState<ActivityCardData[]>([]);
	const [draftAnchorIndex, setDraftAnchorIndex] = useState<number | null>(null);
	const [draftSeed, setDraftSeed] = useState(0);
	const [selectedActivityIds, setSelectedActivityIds] = useState<Set<string>>(new Set());
	const [selectionAnchorIndex, setSelectionAnchorIndex] = useState<number | null>(null);
	const ownRef = useRef<HTMLDivElement | null>(null);

	const baseActivityCards = useMemo<ActivityCardData[]>(() => {
		const steps = subPhase.steps ?? [];
		return steps.flatMap((step, stepIndex) => {
			const subSteps = step.subSteps ?? [];
			if (step.stepType === 'container' && subSteps.length > 0) {
				return subSteps.map((subStep, subStepIndex) => ({
					id: subStep.id,
					renderKey: [
						'substep',
						String(phase.id ?? ''),
						String(subPhase.id ?? ''),
						String(step.id ?? ''),
						String(subStep.id ?? ''),
						String(stepIndex),
						String(subStepIndex),
					].join('::'),
					title: subStep.title,
					description: subStep.description ?? step.description,
					subActivityCount: 0,
					status: liveStatusByStepId.get(subStep.id) ?? subStep.status,
					definitionStatus:
						(subStep as Record<string, unknown>).definition_status as string | undefined ??
						((subStep as Record<string, unknown>).definitionStatus as string | undefined),
					hasAgent: Boolean(subStep.agent?.name),
					onClick: () => onSubStepClick?.(subStep, step),
				}));
			}

			return [{
				id: step.id,
				renderKey: [
					'step',
					String(phase.id ?? ''),
					String(subPhase.id ?? ''),
					String(step.id ?? ''),
					String(stepIndex),
				].join('::'),
				title: step.title,
				description: stepDescriptionById.get(step.id) || step.description || (step['step_description'] as string | undefined),
				subActivityCount: step.subSteps?.length ?? 0,
				status: liveStatusByStepId.get(step.id) ?? step.status,
				definitionStatus:
					(step as Record<string, unknown>).definition_status as string | undefined ??
					((step as Record<string, unknown>).definitionStatus as string | undefined),
				hasAgent: Boolean(step.agent?.name),
				onClick: () => onStepClick?.(step, subPhase, phase),
			}];
		});
	}, [subPhase, onStepClick, onSubStepClick, phase, liveStatusByStepId]);

	useEffect(() => {
		setLocalActivities(baseActivityCards);
		setDraftAnchorIndex(null);
	}, [baseActivityCards]);

	useEffect(() => {
		setSelectedActivityIds(new Set());
		setSelectionAnchorIndex(null);
	}, [subPhase.id]);

	useEffect(() => {
		onSelectionChange?.(subPhase.id, new Set(selectedActivityIds));
	}, [onSelectionChange, selectedActivityIds, subPhase.id]);

	useEffect(() => {
		const container = ownRef.current?.closest('.journey-dotted-surface') as HTMLElement | null;
		if (!container) return;
		const handleMarqueeSelect = (event: Event) => {
			const customEvent = event as CustomEvent<{ subPhaseId: string; selectedActivityIds: string[] }>;
			if (customEvent.detail.subPhaseId === subPhase.id) {
				setSelectedActivityIds(new Set(customEvent.detail.selectedActivityIds));
			} else {
				// Clear selection in lanes not part of this marquee sweep
				setSelectedActivityIds(new Set());
			}
		};
		const handleClearSelection = () => {
			setSelectedActivityIds((previous) => (previous.size === 0 ? previous : new Set()));
			setSelectionAnchorIndex(null);
		};
		container.addEventListener('flow-marquee-select', handleMarqueeSelect);
		container.addEventListener('flow-clear-selection', handleClearSelection);
		return () => {
			container.removeEventListener('flow-marquee-select', handleMarqueeSelect);
			container.removeEventListener('flow-clear-selection', handleClearSelection);
		};
	}, [subPhase.id]);

	const handleActivitySelection = useCallback((
		activity: ActivityCardData,
		activityIndex: number,
		event: React.MouseEvent<HTMLButtonElement>,
	) => {
		const isToggleSelection = event.metaKey || event.ctrlKey;
		const isRangeSelection = event.shiftKey;

		setSelectedActivityIds((previousSelection) => {
			if (isRangeSelection && selectionAnchorIndex !== null) {
				const start = Math.min(selectionAnchorIndex, activityIndex);
				const end = Math.max(selectionAnchorIndex, activityIndex);
				const nextSelection = new Set<string>(previousSelection);
				for (let index = start; index <= end; index += 1) {
					const rangedActivity = localActivities[index];
					if (rangedActivity) nextSelection.add(rangedActivity.id);
				}
				return nextSelection;
			}
			if (isToggleSelection) {
				const nextSelection = new Set<string>(previousSelection);
				if (nextSelection.has(activity.id)) {
					nextSelection.delete(activity.id);
				} else {
					nextSelection.add(activity.id);
				}
				return nextSelection;
			}
			return new Set<string>([activity.id]);
		});

		setSelectionAnchorIndex(activityIndex);

		setSelectedActivityIds((current) => {
			const selected = Array.from(current).map((id) => {
				const found = localActivities.find((a) => a.id === id);
				return { id, title: found?.title ?? id, subPhaseTitle: subPhase.title ?? '', phaseTitle: phase.title ?? '' };
			});
			if (selected.length > 0) {
				console.log('Selected activities (flow view):', selected);
			}
			return current;
		});
	}, [localActivities, selectionAnchorIndex, subPhase.title, phase.title]);

	const activitySelectionGroups = useMemo<ActivitySelectionGroup[]>(() => {
		const groups: ActivitySelectionGroup[] = [];
		let currentActivities: ActivityCardData[] = [];
		let currentIsSelected = false;
		let currentStartIndex = 0;

		localActivities.forEach((activity, index) => {
			const isSelected = selectedActivityIds.has(activity.id);
			if (currentActivities.length === 0) {
				currentActivities = [activity];
				currentIsSelected = isSelected;
				currentStartIndex = index;
				return;
			}
			if (isSelected === currentIsSelected) {
				currentActivities.push(activity);
				return;
			}
			groups.push({ activities: currentActivities, isSelected: currentIsSelected, startIndex: currentStartIndex });
			currentActivities = [activity];
			currentIsSelected = isSelected;
			currentStartIndex = index;
		});

		if (currentActivities.length > 0) {
			groups.push({ activities: currentActivities, isSelected: currentIsSelected, startIndex: currentStartIndex });
		}
		return groups;
	}, [localActivities, selectedActivityIds]);

	const handleOpenAddActivityDraft = useCallback((anchorIndex: number) => {
		setDraftAnchorIndex(anchorIndex);
		setDraftSeed((prev) => prev + 1);

		// Scroll into view to make the new activity card fully visible
		setTimeout(() => {
			const laneNode = ownRef.current;
			if (laneNode) {
				const rect = laneNode.getBoundingClientRect();
				const popoverHeight = 144 + 48; // h-36 + button height
				if (rect.bottom + popoverHeight > window.innerHeight) {
					laneNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
				}
			}
		}, 0);
	}, []);

	const handleSaveDraftActivity = useCallback((draftTitle: string, draftDescription: string) => {
		const title = draftTitle || 'New Activity';
		const description = draftDescription || 'No description provided';
		const orderedSteps = (subPhase.steps ?? []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
		if (orderedSteps.length === 0) {
			setDraftAnchorIndex(null);
			return;
		}

		const fallbackAnchor = orderedSteps[orderedSteps.length - 1];
		const insertIndex = draftAnchorIndex === null ? localActivities.length - 1 : Math.min(localActivities.length - 1, draftAnchorIndex);
		const anchorActivity = insertIndex >= 0 ? localActivities[insertIndex] : null;
		const anchorStep = anchorActivity
			? (orderedSteps.find((step) => step.id === anchorActivity.id)
				?? orderedSteps.find((step) => (step.subSteps ?? []).some((subStep) => subStep.id === anchorActivity.id))
				?? fallbackAnchor)
			: fallbackAnchor;

		setDraftAnchorIndex(null);

		if (onAddStep) {
			void onAddStep(subPhase, phase, anchorStep, title, description);
			return;
		}

		const timestamp = Date.now();
		const newActivity: ActivityCardData = {
			id: `new-activity-${timestamp}`,
			renderKey: [
				'draft',
				String(phase.id ?? ''),
				String(subPhase.id ?? ''),
				String(timestamp),
			].join('::'),
			title,
			description,
			subActivityCount: 0,
			status: 'not_started',
		};

		setLocalActivities((prev) => {
			const insertAt = draftAnchorIndex === null ? prev.length : Math.min(prev.length, draftAnchorIndex + 1);
			const next = [...prev];
			next.splice(insertAt, 0, newActivity);
			return next;
		});
	}, [draftAnchorIndex, localActivities, onAddStep, phase, subPhase]);

	const activityCount = (localActivities.length > 0 ? localActivities.length : 1) + (draftAnchorIndex !== null ? 1 : 0);
	const baseSubPhaseActivityCount = subPhase.steps?.reduce((sum, step) => sum + getActivityCountForStep(step), 0) ?? 0;
	const addedActivitiesCount = Math.max(0, localActivities.length - baseActivityCards.length);
	const subPhaseActivityCount = baseSubPhaseActivityCount + addedActivitiesCount;
	const subPhaseStatusText = resolveSubPhaseStatusLabel(
		subPhase.status,
		baseActivityCards.map((activity) => activity.status),
	);

	return (
		<div
			ref={(node) => {
				ownRef.current = node;
				laneRef?.(node);
			}}
			className="flex items-start gap-0"
		>
			<JourneyInfoCard
				title={subPhase.title ?? phase.title}
				description={
					subPhase.description ||
					(subPhase.steps?.[0]?.['step_description'] as string | undefined) ||
					subPhase.steps?.[0]?.description
				}
				color={color}
				variant="sub"
				labelPrefix="Sub Phase"
				colorWithOpacityFn={colorWithOpacityFn}
				order={subPhase.order ?? 1}
				stats={[
					{ icon: gitMergeIcon, alt: 'Activities', text: `${String(subPhaseActivityCount)} ${subPhaseActivityCount === 1 ? 'Activity' : 'Activities'}` },
					{ icon: rowsIcon, alt: 'Status', text: subPhaseStatusText },
				]}
			/>

			<SubPhaseToActivityEdges count={activityCount} />

			<div className="flex flex-col gap-3 shrink-0">
				{localActivities.length > 0 ? (
					activitySelectionGroups.map((group, groupIndex) => (
						<div key={`activity-group-${groupIndex}`} className="flex flex-col gap-3">
							{group.activities.map((activity, activityOffset) => {
								const activityIndex = group.startIndex + activityOffset;
								const isActivitySelected = selectedActivityIds.has(activity.id);
								return (
									<React.Fragment key={activity.renderKey}>
										<div
											data-flow-activity-id={activity.id}
											data-flow-subphase-id={subPhase.id}
										>
											<JourneyInfoCard
												title={activity.title}
												description={activity.description}
												journeyId={journeyId}
												journeyTiming={journeyTiming}
												color={color}
												variant="sub"
												labelPrefix="Activity"
												status={activity.status}
												definitionStatus={activity.definitionStatus}
												hasAgent={activity.hasAgent}
												colorWithOpacityFn={colorWithOpacityFn}
												order={activityIndex + 1}
												isSelected={isActivitySelected}
												isInSelectionGroup={false}
												onClick={(event) => handleActivitySelection(activity, activityIndex, event)}
												onAddActivity={() => handleOpenAddActivityDraft(activityIndex)}
												stats={[
													...(activity.subActivityCount > 0
														? [{ icon: gitMergeIcon, alt: 'Sub-Activities', text: `${String(activity.subActivityCount)} ${activity.subActivityCount === 1 ? 'Sub-Activity' : 'Sub-Activities'}` }]
														: []),
													{ icon: rowsIcon, alt: 'Status', text: resolveActivityStatusLabel(activity.status) },
												]}
											/>
										</div>
										{draftAnchorIndex === activityIndex ? (
											<NewActivityDraftCard
												key={`activity-draft-${subPhase.id}-${draftSeed}`}
												order={activityIndex + 2}
												color={color}
												colorWithOpacityFn={colorWithOpacityFn}
												onSave={handleSaveDraftActivity}
												onCancel={() => setDraftAnchorIndex(null)}
											/>
										) : null}
									</React.Fragment>
								);
							})}
						</div>
					))
				) : (
					<>
						<JourneyInfoCard
							title={subPhase.title ?? phase.title}
							description={
								subPhase.description ||
								(subPhase.steps?.[0]?.['step_description'] as string | undefined) ||
								subPhase.steps?.[0]?.description
							}
							journeyId={journeyId}
							journeyTiming={journeyTiming}
							color={color}
							variant="sub"
							labelPrefix="Activity"
							status={subPhase.status}
							colorWithOpacityFn={colorWithOpacityFn}
							order={1}
							onAddActivity={() => handleOpenAddActivityDraft(0)}
							stats={[
								{ icon: rowsIcon, alt: 'Status', text: subPhaseStatusText },
							]}
						/>
						{draftAnchorIndex !== null ? (
							<NewActivityDraftCard
								key={`activity-draft-empty-${subPhase.id}-${draftSeed}`}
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
	);
};

interface PhaseRowProps {
	phase: StrategyFlowPhase;
	phaseIndex: number;
	totalPhases: number;
	journeyId?: string;
	journeyTiming?: JourneyExecutionTimingResponse | null;
	color: string;
	isCollapsedAll: boolean;
	onStepClick?: (step: StrategyFlowStep, subPhase: StrategyFlowSubPhase, phase: StrategyFlowPhase) => void;
	onSubStepClick?: (subStep: StrategyFlowSubStep, step: StrategyFlowStep) => void;
	onAddStep?: (
		subPhase: StrategyFlowSubPhase,
		phase: StrategyFlowPhase,
		anchorStep: StrategyFlowStep,
		title: string,
		description: string,
	) => Promise<void>;
	colorWithOpacityFn: (hexColor: string, opacity: number) => string;
	liveStatusByStepId: Map<string, string>;
	stepDescriptionById: Map<string, string>;
	onSelectionChange?: (subPhaseId: string, selectedIds: Set<string>) => void;
}

const PhaseRow: React.FC<PhaseRowProps> = ({ phase, phaseIndex, totalPhases, journeyId, journeyTiming, color, isCollapsedAll, onStepClick, onSubStepClick, onAddStep, colorWithOpacityFn, liveStatusByStepId, stepDescriptionById, onSelectionChange }) => {
	const rowRef = useRef<HTMLDivElement>(null);
	const phaseCardRef = useRef<HTMLDivElement>(null);
	const subPhaseLaneRefs = useRef<Map<string, HTMLDivElement>>(new Map());
	const subPhases = phase.subPhases ?? [];
	const phaseActivityCount = countActivities(phase);
	const phaseAgentsCount = countAgents(phase);
	const [subPhaseTargetYs, setSubPhaseTargetYs] = useState<number[]>([]);

	const registerSubPhaseLaneRef = useCallback((subPhaseId: string, node: HTMLDivElement | null) => {
		if (node) {
			subPhaseLaneRefs.current.set(subPhaseId, node);
			return;
		}
		subPhaseLaneRefs.current.delete(subPhaseId);
	}, []);

	useEffect(() => {
		if (isCollapsedAll || subPhases.length === 0) {
			setSubPhaseTargetYs([]);
			return;
		}

		const measureTargets = () => {
			const nextTargets = subPhases
				.map((subPhase) => subPhaseLaneRefs.current.get(subPhase.id))
				.filter((node): node is HTMLDivElement => Boolean(node))
				.map((node) => node.offsetTop + CARD_CENTER_Y);

			if (nextTargets.length === 0) {
				return;
			}

			setSubPhaseTargetYs((previousTargets) => {
				if (
					previousTargets.length === nextTargets.length &&
					previousTargets.every((value, index) => value === nextTargets[index])
				) {
					return previousTargets;
				}
				return nextTargets;
			});
		};

		measureTargets();

		const observer = new ResizeObserver(measureTargets);
		subPhases.forEach((subPhase) => {
			const laneNode = subPhaseLaneRefs.current.get(subPhase.id);
			if (laneNode) {
				observer.observe(laneNode);
			}
		});

		const rowNode = rowRef.current;
		if (rowNode) {
			observer.observe(rowNode);
		}

		window.addEventListener('resize', measureTargets);

		return () => {
			observer.disconnect();
			window.removeEventListener('resize', measureTargets);
		};
	}, [isCollapsedAll, subPhases]);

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
						badgeIcon={JOURNEY_PHASE_ICON}
						colorWithOpacityFn={colorWithOpacityFn}
						order={phase.order}
						stats={[
							{ icon: JOURNEY_SUBPHASE_ICON, alt: 'Sub-Phases', text: `${String(phase.subPhases?.length ?? 0).padStart(2, '0')} ${(phase.subPhases?.length ?? 0) === 1 ? 'Sub-Phase' : 'Sub-Phases'}` },
							{ icon: JOURNEY_HIERARCHY_ICON, alt: 'Activities', text: `${String(phaseActivityCount).padStart(2, '0')} ${phaseActivityCount === 1 ? 'Activity' : 'Activities'}` },
							{ icon: JOURNEY_AGENTS_ICON, alt: 'Agents', text: `${phaseAgentsCount} ${phaseAgentsCount === 1 ? 'Agent' : 'Agents'}` },
						]}
					/>
				</div>

				{!isCollapsedAll && (subPhases.length > 0 ? (
					<div className="flex items-start gap-0">
						<PhaseToSubPhaseEdges count={subPhases.length} targetYs={subPhaseTargetYs} />
						<div className="flex flex-col gap-6 lg:gap-8 shrink-0">
							{subPhases.map((subPhase) => (
								<SubPhaseLane
									key={subPhase.id}
									phase={phase}
									subPhase={subPhase}
									journeyId={journeyId}
									journeyTiming={journeyTiming}
									color={color}
									onStepClick={onStepClick}
									onSubStepClick={onSubStepClick}
									onAddStep={onAddStep}
									colorWithOpacityFn={colorWithOpacityFn}
									liveStatusByStepId={liveStatusByStepId}
									stepDescriptionById={stepDescriptionById}
									laneRef={(node) => registerSubPhaseLaneRef(subPhase.id, node)}
									onSelectionChange={onSelectionChange}
								/>
							))}
						</div>
					</div>
				) : (
					<div className="flex items-start gap-0">
						<PhaseToSubPhaseEdge />
						<JourneyInfoCard
							title={phase.title}
							description={phase.description}
							color={color}
							variant="sub"
							labelPrefix="Sub Phase"
							colorWithOpacityFn={colorWithOpacityFn}
							order={1}
							stats={[
								{ icon: gitMergeIcon, alt: 'Activities', text: '0 Activities' },
								{ icon: rowsIcon, alt: 'Status', text: resolveActivityStatusLabel(phase.status) },
							]}
						/>
					</div>
				))}
			</div>

			{phaseIndex < totalPhases - 1 && <HierarchyPhaseToPhaseEdge rowRef={rowRef} phaseCardRef={phaseCardRef} />}
		</div>
	);
};

const HierarchicalJourneyFlowMode: React.FC<HierarchicalJourneyFlowModeProps> = ({
	document,
	journeyId,
	journeyTiming,
	onStepClick,
	onSubStepClick,
	onAddStep,
	onExitMode: _onExitMode,
	getPhaseColor,
	colorWithOpacity,
	fitViewRequest,
	isPanModeActive = false,
	onTogglePanMode: _onTogglePanMode,
	isCollapsedAll = false,
	zoomLevel: zoomLevelProp,
	onSelectedActivityCountChange,
	onSelectedActivityIdsChange,
}) => {
	const [selectedActivityIdsBySubPhase, setSelectedActivityIdsBySubPhase] = useState<Map<string, Set<string>>>(new Map());

	const handleSubPhaseSelectionChange = useCallback((subPhaseId: string, selectedIds: Set<string>) => {
		setSelectedActivityIdsBySubPhase((prev) => {
			const existing = prev.get(subPhaseId);
			const isSame =
				existing !== undefined &&
				existing.size === selectedIds.size &&
				Array.from(selectedIds).every((id) => existing.has(id));

			if (isSame) {
				return prev;
			}

			const next = new Map(prev);
			if (selectedIds.size === 0) {
				next.delete(subPhaseId);
			} else {
				next.set(subPhaseId, new Set(selectedIds));
			}
			return next;
		});
	}, []);

	useEffect(() => {
		const totalSelected = Array.from(selectedActivityIdsBySubPhase.values()).reduce(
			(total, set) => total + set.size,
			0,
		);
		onSelectedActivityCountChange?.(totalSelected);
	}, [onSelectedActivityCountChange, selectedActivityIdsBySubPhase]);

	useEffect(() => {
		const selectedIds = Array.from(selectedActivityIdsBySubPhase.values()).flatMap((set) =>
			Array.from(set),
		);
		onSelectedActivityIdsChange?.(selectedIds);
	}, [onSelectedActivityIdsChange, selectedActivityIdsBySubPhase]);

	const phases = useMemo(() => document.phases ?? [], [document.phases]);

	const stepDescriptionById = useMemo(() => {
		const map = new Map<string, string>();
		const rawSteps = (document as unknown as Record<string, unknown>).steps;
		if (Array.isArray(rawSteps)) {
			for (const s of rawSteps as Record<string, unknown>[]) {
				const id = s.id as string | undefined;
				const desc = (s.description as string | undefined);
				if (id && desc) map.set(id, desc);
			}
		}
		return map;
	}, [document]);

	// Subscribe to live execution status from the step progress store
	const { completedSteps, failedSteps, currentStartedStepKey, stepUuidByStepKey } = useStepProgress();

	// Build a map from step/subStep ID → live execution status
	// Replicates the same step-N numbering used by strategyFlowToDiagramFlow
	const liveStatusByStepId = useMemo(() => {
		const completedSet = new Set(completedSteps);
		const failedSet = new Set(failedSteps);
		const statusMap = new Map<string, string>();
		const statusByUuid = new Map<string, 'completed' | 'failed' | 'active'>();

		const statusWeight: Record<'completed' | 'active' | 'failed', number> = {
			completed: 1,
			active: 2,
			failed: 3,
		};

		const setStatusByUuid = (stepKey: string, status: 'completed' | 'failed' | 'active') => {
			const stepUuid = stepUuidByStepKey[stepKey];
			if (!stepUuid) return;
			const existingStatus = statusByUuid.get(stepUuid);
			if (!existingStatus || statusWeight[status] > statusWeight[existingStatus]) {
				statusByUuid.set(stepUuid, status);
			}
		};

		completedSet.forEach((stepKey) => setStatusByUuid(stepKey, 'completed'));
		failedSet.forEach((stepKey) => setStatusByUuid(stepKey, 'failed'));
		if (currentStartedStepKey) {
			setStatusByUuid(currentStartedStepKey, 'active');
		}

		const sortedPhases = [...phases].sort(
			(a, b) => (a.layout?.columnIndex ?? a.order ?? 0) - (b.layout?.columnIndex ?? b.order ?? 0)
		);
		let globalStepIndex = 0;

		for (const phase of sortedPhases) {
			const sortedSubPhases = [...(phase.subPhases ?? [])].sort(
				(a, b) => (a.order ?? 0) - (b.order ?? 0)
			);
			for (const subPhase of sortedSubPhases) {
				for (const step of (subPhase.steps ?? []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
					globalStepIndex++;
					const stepKey = `step-${globalStepIndex}`;
					const subSteps = step.subSteps ?? [];
					const isContainer = step.stepType === 'container' && subSteps.length > 0;
					const stepUuid = (step as { stepUuid?: string }).stepUuid;
					const stepStatusFromUuid = stepUuid ? statusByUuid.get(stepUuid) : undefined;

					if (!isContainer) {
						if (stepStatusFromUuid) {
							statusMap.set(step.id, stepStatusFromUuid);
						} else if (failedSet.has(stepKey)) {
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
							const subStepUuid = (subStep as { stepUuid?: string }).stepUuid;
							const childStatusFromUuid = subStepUuid ? statusByUuid.get(subStepUuid) : undefined;
							if (childStatusFromUuid) {
								statusMap.set(subStep.id, childStatusFromUuid);
							} else if (failedSet.has(childKey)) {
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
	}, [phases, completedSteps, failedSteps, currentStartedStepKey, stepUuidByStepKey]);

	const activityMetaById = useMemo(() => {
		const map = new Map<string, { title: string; subPhaseId: string; subPhaseTitle: string; phaseTitle: string }>();
		phases.forEach((phase) => {
			(phase.subPhases ?? []).forEach((subPhase) => {
				(subPhase.steps ?? []).forEach((step) => {
					const subSteps = step.subSteps ?? [];
					if (step.stepType === 'container' && subSteps.length > 0) {
						subSteps.forEach((subStep) => {
							map.set(subStep.id, { title: subStep.title, subPhaseId: subPhase.id, subPhaseTitle: subPhase.title ?? '', phaseTitle: phase.title ?? '' });
						});
					} else {
						map.set(step.id, { title: step.title, subPhaseId: subPhase.id, subPhaseTitle: subPhase.title ?? '', phaseTitle: phase.title ?? '' });
					}
				});
			});
		});
		return map;
	}, [phases]);

	const zoomLevel = zoomLevelProp ?? 100;
	const contentRef = useRef<HTMLDivElement>(null);
	const flowPanHandlers = useDragToPan(contentRef, isPanModeActive);

	const [marqueeRect, setMarqueeRect] = useState<{
		left: number;
		top: number;
		width: number;
		height: number;
	} | null>(null);

	const handleFlowMouseDownCapture = useCallback(
		(event: React.MouseEvent<HTMLDivElement>) => {
			if (isPanModeActive || event.button !== 0) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest("button, input, textarea, select, a, [role='button']")) return;
			const container = contentRef.current;
			if (!container) return;

			const clickedActivityElement = target?.closest('[data-flow-activity-id]');
			if (!clickedActivityElement) {
				container.dispatchEvent(new CustomEvent('flow-clear-selection'));
			}

			const startClientX = event.clientX;
			const startClientY = event.clientY;
			let isSelecting = false;
			const marqueeSelected = new Map<string, Set<string>>();

			const handleMouseMove = (moveEvent: MouseEvent) => {
				if (!isSelecting && Math.abs(moveEvent.clientX - startClientX) < 6 && Math.abs(moveEvent.clientY - startClientY) < 6) return;
				isSelecting = true;

				const viewportRect = {
					left: Math.min(startClientX, moveEvent.clientX),
					right: Math.max(startClientX, moveEvent.clientX),
					top: Math.min(startClientY, moveEvent.clientY),
					bottom: Math.max(startClientY, moveEvent.clientY),
				};

				const containerRect = container.getBoundingClientRect();
				setMarqueeRect({
					left: viewportRect.left - containerRect.left,
					top: viewportRect.top - containerRect.top,
					width: viewportRect.right - viewportRect.left,
					height: viewportRect.bottom - viewportRect.top,
				});

				marqueeSelected.clear();
				container.querySelectorAll<HTMLElement>('[data-flow-activity-id]').forEach((el) => {
					const activityId = el.dataset.flowActivityId;
					const subPhaseId = el.dataset.flowSubphaseId;
					if (!activityId || !subPhaseId) return;
					if (rectanglesIntersect(viewportRect, el.getBoundingClientRect())) {
						if (!marqueeSelected.has(subPhaseId)) marqueeSelected.set(subPhaseId, new Set());
						marqueeSelected.get(subPhaseId)?.add(activityId);
					}
				});

				marqueeSelected.forEach((activitySet, subPhaseId) => {
					container.dispatchEvent(new CustomEvent('flow-marquee-select', {
						detail: { subPhaseId, selectedActivityIds: Array.from(activitySet) },
					}));
				});
			};

			const handleMouseUp = () => {
				window.removeEventListener('mousemove', handleMouseMove);
				window.removeEventListener('mouseup', handleMouseUp);
				setMarqueeRect(null);
				if (!isSelecting) return;
				const allSelected: Array<{ id: string; title: string; subPhaseId: string; subPhaseTitle: string; phaseTitle: string }> = [];
				marqueeSelected.forEach((activitySet) => {
					activitySet.forEach((activityId) => {
						const meta = activityMetaById.get(activityId);
						if (meta) allSelected.push({ id: activityId, ...meta });
					});
				});
				if (allSelected.length > 0) console.log('Selected activities (flow view):', allSelected);
			};

			window.addEventListener('mousemove', handleMouseMove);
			window.addEventListener('mouseup', handleMouseUp);
		},
		[isPanModeActive, activityMetaById],
	);

	const handleFitView = useCallback(() => {
		if (contentRef.current) {
			contentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
		}
	}, []);

	useEffect(() => {
		if (typeof fitViewRequest !== 'number' || fitViewRequest <= 0) {
			return;
		}

		handleFitView();
	}, [fitViewRequest, handleFitView]);

	return (
		<div className="flex flex-col flex-1 min-h-0 relative bg-[var(--color-bg-subtle)]">
			<div
				ref={contentRef}
				className="flex-1 overflow-auto relative journey-dotted-surface"
				onMouseDownCapture={handleFlowMouseDownCapture}
				style={{
					scrollbarWidth: 'thin',
					userSelect: marqueeRect ? 'none' : undefined,
				}}
			>
				{marqueeRect && (
					<div
						className="absolute z-50 pointer-events-none"
						style={{
							left: marqueeRect.left,
							top: marqueeRect.top,
							width: marqueeRect.width,
							height: marqueeRect.height,
							border: '1px solid #409eff',
							background: 'rgba(64, 158, 255, 0.15)',
						}}
					/>
				)}
				<div
					className="origin-top-left transition-transform duration-200 p-6"
					style={{
						transform: `scale(${zoomLevel / 100})`,
						transformOrigin: 'top left',
						width: `${10000 / zoomLevel}%`,
					}}
				>
					<div className="flex flex-col gap-8 pb-24">
						{phases.map((phase, phaseIndex) => (
							<PhaseRow
								key={phase.id}
								phase={phase}
								phaseIndex={phaseIndex}
								totalPhases={phases.length}
								journeyId={journeyId}
								journeyTiming={journeyTiming}
								color={getPhaseColor(phaseIndex)}
								isCollapsedAll={isCollapsedAll}
								onStepClick={onStepClick}
								onSubStepClick={onSubStepClick}
								onAddStep={onAddStep}
								colorWithOpacityFn={colorWithOpacity}
								liveStatusByStepId={liveStatusByStepId}
								stepDescriptionById={stepDescriptionById}
								onSelectionChange={handleSubPhaseSelectionChange}
							/>
						))}
					</div>
				</div>
				{isPanModeActive ? (
					<div
						aria-hidden="true"
						className={`absolute inset-0 z-[5] ${flowPanHandlers.isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
						{...flowPanHandlers.overlayProps}
					/>
				) : null}
			</div>
		</div>
	);
};

export default HierarchicalJourneyFlowMode;
