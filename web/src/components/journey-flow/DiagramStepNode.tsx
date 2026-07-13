import { Handle, type NodeProps, Position } from '@xyflow/react';
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { MdCheck, MdInfo, MdOutlineRefresh } from 'react-icons/md';

import threeDotsIcon from '../../icons/3dots.svg';
import agentIcon from '../../icons/agent.svg';
import definedIcon from '../../icons/defined.svg';
import draftIcon from '../../icons/edit-02.svg';
import forwardIcon from '../../icons/forward.svg';
import moveIcon from '../../icons/move.svg';
import readyForExecutionIcon from '../../icons/ready-for-execution.svg';
import reviewIcon from '../../icons/review.svg';
import xCloseIcon from '../../icons/x-close.svg';
import { useRightPanel } from '../../stores';
import type { DiagramStepNodeData } from '../../utils/journeyFlowToReactFlow';
import {
  getPrimaryAgentIdFromStep,
  resolveJourneyStepBadgeStatus,
} from '../../utils/journeyStepBadgeStatus';
import AppTooltip from '../AppTooltip';

import type { StepNodeMenuActionId } from './StepNodeDropdownMenu';
import StepNodeDropdownMenu from './StepNodeDropdownMenu';

const BADGE_ICON_SIZE = 10;
/** Diagram step: execution-detail badges (status) sit inside the step on the right. */
const DIAGRAM_BADGE_CLASS = 'journey-flow-diagram__step-badge';

const GitBranchIcon = ({ className }: { className?: string }) => (
  <svg
    className={className}
    width={13}
    height={13}
    viewBox="0 0 13 13"
    fill="none"
    aria-hidden
    style={{ flexShrink: 0 }}
  >
    <path
      d="M1.625 1.625V7.15C1.625 8.06009 1.625 8.51513 1.80211 8.86274C1.95791 9.1685 2.2065 9.41709 2.51227 9.57289C2.85987 9.75 3.31491 9.75 4.225 9.75H8.125M8.125 9.75C8.125 10.6475 8.85254 11.375 9.75 11.375C10.6475 11.375 11.375 10.6475 11.375 9.75C11.375 8.85254 10.6475 8.125 9.75 8.125C8.85254 8.125 8.125 8.85254 8.125 9.75ZM1.625 4.33333L8.125 4.33333M8.125 4.33333C8.125 5.2308 8.85254 5.95833 9.75 5.95833C10.6475 5.95833 11.375 5.2308 11.375 4.33333C11.375 3.43587 10.6475 2.70833 9.75 2.70833C8.85254 2.70833 8.125 3.43587 8.125 4.33333Z"
      stroke="currentColor"
      strokeWidth="1.08333"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ADD_STEP_HIDE_DELAY_MS = 400;
const STEP_TITLE_MAX_CHARS = 20;

function truncateStepTitle(title: string, maxChars: number): string {
  if (title.length <= maxChars) return title;
  return `${title.slice(0, maxChars)}...`;
}

const DiagramStepNode: React.FC<NodeProps> = ({ data, selected: rfSelected }) => {
  const { t } = useTranslation('journey');
  const d = data as DiagramStepNodeData;
  const location = useLocation();
  const stateAny = (location.state ?? {});
  const task_id = (stateAny as { task_id?: string } | null)?.task_id;
  const step_id = (stateAny as { step_id?: string } | null)?.step_id;
  const isTaskView = task_id != null && step_id != null;
  const taskDisabled = Boolean((d as unknown as Record<string, unknown>)?.disabled === true);
  const { openStepConfig, activeStepId } = useRightPanel();
  // selected = active in right-panel OR selected via RF marquee grouping
  const selected = activeStepId === d.id || rfSelected === true;
  const [isHovered, setIsHovered] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownAnchorEl, setDropdownAnchorEl] = useState<HTMLElement | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const statusRaw = typeof d.status === 'string' ? d.status.trim().toLowerCase() : '';
  const primaryAgentId = getPrimaryAgentIdFromStep(
    d as unknown as Record<string, unknown>,
  );
  const status = resolveJourneyStepBadgeStatus(statusRaw, primaryAgentId);
  const definitionStatus =
    typeof d.definitionStatus === 'string'
      ? d.definitionStatus.trim().toLowerCase()
      : typeof d.definition_status === 'string'
        ? d.definition_status.trim().toLowerCase()
        : '';
  const isDraftDefinition = definitionStatus === 'draft';
  const isDefinedDefinition = definitionStatus === 'defined';
  const isCompleted = status === 'completed' || d.isCompleted === true;
  const isCurrentStep = d.isCurrentStep === true || status === 'started' || status === 'in_progress';
  const isReady = status === 'ready';
  const isReview = status === 'review';
  const isUnderReview = status === 'under_review' || status === 'under review';
  const isFailed = status === 'failed' || (status.length > 0 && status.endsWith('_failed'));
  const hasStatusBadge =
    (isCompleted && !isFailed) ||
    (!isCompleted && isCurrentStep && !isFailed) ||
    (!isCompleted && !isCurrentStep && isReady && !isFailed) ||
    (!isCompleted && !isCurrentStep && isReview && !isFailed) ||
    isFailed ||
    isUnderReview;

  const handleClick = useCallback(() => {
    openStepConfig({ stepId: d.id, phaseId: d.phaseId, step: d });
  }, [d, openStepConfig]);

  const handleAddStepClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const ext = d as DiagramStepNodeData & {
        onRequestAddStep?: (stepId: string, phaseId: string, anchorEl: HTMLElement) => void;
      };
      if (ext.onRequestAddStep) {
        ext.onRequestAddStep(d.id, d.phaseId, e.currentTarget);
      } else {
        (d as DiagramStepNodeData & { onAddStepBelow?: () => void }).onAddStepBelow?.();
      }
    },
    [d]
  );

  const showAddStep = useCallback(() => {
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
    setIsHovered(true);
  }, []);

  const scheduleHideAddStep = useCallback(() => {
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    hideTimeoutRef.current = setTimeout(() => {
      hideTimeoutRef.current = null;
      setIsHovered(false);
    }, ADD_STEP_HIDE_DELAY_MS);
  }, []);

  const handleMoreOptionsClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setDropdownAnchorEl(e.currentTarget);
    setIsDropdownOpen(true);
  }, []);

  const handleDropdownClose = useCallback(() => {
    setIsDropdownOpen(false);
    setDropdownAnchorEl(null);
  }, []);

  const handleDropdownAction = useCallback(
    (actionId: StepNodeMenuActionId) => {
      if (actionId === 'open') {
        openStepConfig({ stepId: d.id, phaseId: d.phaseId, step: d });
      } else if (actionId === 'add-sub-step' && dropdownAnchorEl) {
        const ext = d as DiagramStepNodeData & {
          onRequestAddStep?: (
            stepId: string,
            phaseId: string,
            anchorEl: HTMLElement,
            asSubStep?: boolean
          ) => void;
        };
        if (ext.onRequestAddStep) {
          ext.onRequestAddStep(d.id, d.phaseId, dropdownAnchorEl, true);
        }
      } else if (actionId === 'assign-members') {
        openStepConfig({
          stepId: d.id,
          phaseId: d.phaseId,
          step: d,
          initialTab: 'assign-members',
        });
      } else if (actionId === 'delete') {
        const ext = d as DiagramStepNodeData & {
          onRequestDeleteStep?: (stepId: string) => void;
        };
        if (ext.onRequestDeleteStep) {
          ext.onRequestDeleteStep(d.id);
        }
      }
    },
    [d, openStepConfig, dropdownAnchorEl]
  );

  return (
    <div
      className={`journey-flow-diagram__step-node-wrapper`}
      data-is-task-view={isTaskView}
      onMouseEnter={!isTaskView ? showAddStep : undefined}
      onMouseLeave={!isTaskView ? scheduleHideAddStep : undefined}
    >
      <div
        className={`journey-flow-diagram__step-node-rf${selected ? ' journey-flow-diagram__step-node-rf--selected' : ''}${d.isSubStep ? ' journey-flow-diagram__step-node-rf--substep' : ''}${taskDisabled ? ' journey-flow-diagram__step-node-rf--disabled' : ''}`}
        role="button"
        tabIndex={0}
        onClick={taskDisabled ? undefined : handleClick}
        onKeyDown={(e) => {
          if (!taskDisabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            handleClick();
          }
        }}
        aria-label={t('aria?.step', { title: d.displayTitle })}
      >
        <Handle type="target" position={Position.Left} id="left" />
        <Handle type="target" position={Position.Top} id="top" />
        <Handle type="source" position={Position.Right} id="right" />
        <Handle type="source" position={Position.Bottom} id="bottom" />
        {d.isSubStep ? (
          <>
            <div className="journey-flow-diagram__substep-icon-circle">
              <GitBranchIcon className="journey-flow-diagram__substep-icon" />
            </div>
            <span
              className="journey-flow-diagram__step-title journey-flow-diagram__step-title--substep"
            >
              <AppTooltip content={d.displayTitle} multiline>
                <span>{isHovered ? truncateStepTitle(d.displayTitle, STEP_TITLE_MAX_CHARS) : d.displayTitle}</span>
              </AppTooltip>
            </span>
          </>
        ) : (
          <>
            <GitBranchIcon className="journey-flow-diagram__step-icon" />
            <span className="journey-flow-diagram__step-title">
              <AppTooltip content={d.displayTitle} multiline>
                <span>{isHovered ? truncateStepTitle(d.displayTitle, STEP_TITLE_MAX_CHARS) : d.displayTitle}</span>
              </AppTooltip>
            </span>
          </>
        )}
        {/* Execution detail badges inside the step (right side) - main steps only */}
        {!d.isSubStep && isCompleted && !isFailed && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--completed journey-flow-diagram__step-badge--green ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.executionCompleted')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.executionCompleted')}</span>
            <MdCheck size={BADGE_ICON_SIZE} />
          </div>
        )}
        {!d.isSubStep && !isCompleted && !isCurrentStep && !isFailed && isDraftDefinition && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--draft journey-flow-diagram__step-badge--draft ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.draftStep')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.draftStep')}</span>
            <img
              src={draftIcon}
              alt=""
              width={BADGE_ICON_SIZE}
              height={BADGE_ICON_SIZE}
              className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
            />
          </div>
        )}
        {!d.isSubStep && !isCompleted && !isCurrentStep && !isFailed && !isDraftDefinition && isDefinedDefinition && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--defined journey-flow-diagram__step-badge--defined ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.definedStep')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.definedStep')}</span>
            <img
              src={definedIcon}
              alt=""
              width={BADGE_ICON_SIZE}
              height={BADGE_ICON_SIZE}
              className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
            />
          </div>
        )}
        {!d.isSubStep && !isCompleted && isCurrentStep && !isFailed && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--in-progress journey-flow-diagram__step-badge--yellow ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.executionInProgressShort')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.executionInProgress')}</span>
            <MdOutlineRefresh size={BADGE_ICON_SIZE} />
          </div>
        )}
        {!d.isSubStep && !isCompleted && !isCurrentStep && isReady && !isFailed && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--ready journey-flow-diagram__step-badge--light-blue ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.readyForExecution')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.readyForExecution')}</span>
            <img
              src={readyForExecutionIcon}
              alt=""
              width={BADGE_ICON_SIZE}
              height={BADGE_ICON_SIZE}
              className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
            />
          </div>
        )}
        {!d.isSubStep && !isCompleted && !isCurrentStep && isReview && !isFailed && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--not-ready ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.agentMissing')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.agentMissing')}</span>
            <img
              src={agentIcon}
              alt=""
              width={BADGE_ICON_SIZE}
              height={BADGE_ICON_SIZE}
              className="journey-flow-step-node__badge-icon"
            />
          </div>
        )}
        {!d.isSubStep && isFailed && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--failed journey-flow-diagram__step-badge--failed ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.cannotBeExecuted')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.cannotBeExecuted')}</span>
            <img
              src={xCloseIcon}
              alt=""
              width={BADGE_ICON_SIZE}
              height={BADGE_ICON_SIZE}
              className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
            />
          </div>
        )}
        {!d.isSubStep && isUnderReview && (
          <div
            className={`journey-flow-step-node__badge journey-flow-step-node__badge--under-review journey-flow-diagram__step-badge--under-review ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.underReview')}
          >
            <span className="journey-flow-step-node__badge-tooltip">{t('badges?.underReview')}</span>
            <img
              src={reviewIcon}
              alt=""
              width={BADGE_ICON_SIZE}
              height={BADGE_ICON_SIZE}
              className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
            />
          </div>
        )}
        {!d.isSubStep && !hasStatusBadge && !isDraftDefinition && !isDefinedDefinition && (
          <div
            className={`journey-flow-step-node__badge journey-flow-diagram__step-badge--info ${DIAGRAM_BADGE_CLASS}`}
            aria-label={t('badges?.info')}
          >
            <MdInfo size={BADGE_ICON_SIZE} />
          </div>
        )}
        {!d.isSubStep && isHovered && !isTaskView && (
          <div className="journey-flow-diagram__step-node-actions nodrag">
            <button
              type="button"
              className="journey-flow-diagram__step-node-action journey-flow-diagram__drag-handle"
              aria-label={t('aria?.move')}
              onClick={(e) => e.stopPropagation()}
            >
              <img src={moveIcon} alt="" width={14} height={14} aria-hidden />
            </button>
            {!isTaskView && (
            <button
              type="button"
              className="journey-flow-diagram__step-node-action journey-flow-diagram__step-node-action--more"
              aria-label={t('aria?.moreOptions')}
              aria-haspopup="menu"
              aria-expanded={isDropdownOpen}
              onClick={handleMoreOptionsClick}
            >
              <img src={threeDotsIcon} alt="" width={14} height={14} aria-hidden />
            </button>)}
            {d.hasSubsteps && (
              <button
                type="button"
                className="journey-flow-diagram__step-node-action journey-flow-diagram__step-node-action--collapse"
                aria-label={d.isCollapsed ? t('aria?.expandSubSteps') : t('aria?.collapseSubSteps')}
                onClick={(e) => {
                  e.stopPropagation();
                  (
                    d as DiagramStepNodeData & {
                      onToggleSubstepsCollapse?: (stepId: string) => void;
                    }
                  ).onToggleSubstepsCollapse?.(d.id);
                }}
              >
                <img
                  src={forwardIcon}
                  alt=""
                  width={14}
                  height={14}
                  aria-hidden
                  style={{ transform: d.isCollapsed ? 'rotate(180deg)' : undefined }}
                />
              </button>
            )}
          </div>
        )}
      </div>
      {isHovered && !isTaskView && (
        <button
          type="button"
          className="journey-flow-diagram__add-step-link nodrag"
          onClick={handleAddStepClick}
          onMouseEnter={showAddStep}
          onMouseLeave={scheduleHideAddStep}
          aria-label={t('aria?.addStep')}
        >
          {t('actions?.addStep')}
        </button>
      )}
      <StepNodeDropdownMenu
        anchorEl={dropdownAnchorEl}
        isOpen={isDropdownOpen}
        onClose={handleDropdownClose}
        onAction={handleDropdownAction}
      />
    </div>
  );
};

export default DiagramStepNode;
