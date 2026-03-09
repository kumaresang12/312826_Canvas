import { Handle, type NodeProps, Position } from '@xyflow/react';
import React, { useCallback } from 'react';
import { MdCheck, MdInfo, MdOutlineRefresh, MdPriorityHigh } from 'react-icons/md';

import agentIcon from '../../icons/agent.svg';
import readyforexecutionIcon from '../../icons/readyforexecution.svg';
import { useRightPanel } from '../../stores';
import type { DiagramStepNodeData } from '../../utils/journeyFlowToReactFlow';

const BADGE_ICON_SIZE = 14;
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

const DiagramStepNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as DiagramStepNodeData;
  const { openStepConfig } = useRightPanel();

  const isCompleted = d.isCompleted === true;
  const isCurrentStep = d.isCurrentStep === true;
  const status = typeof d.status === 'string' ? d.status.trim().toLowerCase() : '';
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

  return (
    <div
      className="journey-flow-diagram__step-node-rf"
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`Step: ${d.displayTitle}`}
    >
      <Handle type="target" position={Position.Left} id="left" />
      <GitBranchIcon className="journey-flow-diagram__step-icon" />
      <span className="journey-flow-diagram__step-title" title={d.displayTitle}>{d.displayTitle}</span>
      {/* Execution detail badges inside the step (right side) */}
      {isCompleted && !isFailed && (
        <div
          className={`journey-flow-step-node__badge journey-flow-step-node__badge--completed journey-flow-diagram__step-badge--green ${DIAGRAM_BADGE_CLASS}`}
          aria-label="Execution Completed"
        >
          <span className="journey-flow-step-node__badge-tooltip">Execution Completed</span>
          <MdCheck size={BADGE_ICON_SIZE} />
        </div>
      )}
      {!isCompleted && isCurrentStep && !isFailed && (
        <div
          className={`journey-flow-step-node__badge journey-flow-step-node__badge--in-progress journey-flow-diagram__step-badge--yellow ${DIAGRAM_BADGE_CLASS}`}
          aria-label="Execution in progress"
        >
          <span className="journey-flow-step-node__badge-tooltip">Execution in Progress</span>
          <MdOutlineRefresh size={BADGE_ICON_SIZE} />
        </div>
      )}
      {!isCompleted && !isCurrentStep && isReady && !isFailed && (
        <div
          className={`journey-flow-step-node__badge journey-flow-step-node__badge--ready journey-flow-diagram__step-badge--light-blue ${DIAGRAM_BADGE_CLASS}`}
          aria-label="Ready for Execution"
        >
          <span className="journey-flow-step-node__badge-tooltip">Ready for Execution</span>
          <img
            src={readyforexecutionIcon}
            alt=""
            width={BADGE_ICON_SIZE}
            height={BADGE_ICON_SIZE}
            className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
          />
        </div>
      )}
      {!isCompleted && !isCurrentStep && isReview && !isFailed && (
        <div
          className={`journey-flow-step-node__badge journey-flow-step-node__badge--not-ready ${DIAGRAM_BADGE_CLASS}`}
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
      {isFailed && (
        <div
          className={`journey-flow-step-node__badge journey-flow-step-node__badge--failed ${DIAGRAM_BADGE_CLASS}`}
          aria-label="Cannot Be Executed"
        >
          <span className="journey-flow-step-node__badge-tooltip">Cannot Be Executed</span>
          <MdPriorityHigh size={BADGE_ICON_SIZE} />
        </div>
      )}
      {isUnderReview && (
        <div
          className={`journey-flow-step-node__badge journey-flow-diagram__step-badge--info ${DIAGRAM_BADGE_CLASS}`}
          aria-label="Under Review"
        >
          <span className="journey-flow-step-node__badge-tooltip">Under Review</span>
          <MdInfo size={BADGE_ICON_SIZE} />
        </div>
      )}
      {!hasStatusBadge && (
        <div
          className={`journey-flow-step-node__badge journey-flow-diagram__step-badge--info ${DIAGRAM_BADGE_CLASS}`}
          aria-label="Info"
        >
          <MdInfo size={BADGE_ICON_SIZE} />
        </div>
      )}
    </div>
  );
};

export default DiagramStepNode;
