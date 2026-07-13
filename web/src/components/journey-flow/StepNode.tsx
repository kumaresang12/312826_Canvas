import { Handle, type NodeProps, Position } from '@xyflow/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MdAdd,
  MdCheck,
  MdChevronRight,
  MdMoreVert,
  MdOutlineRefresh,
} from 'react-icons/md';

import agentIcon from '../../icons/agent.svg';
import definedIcon from '../../icons/defined.svg';
import draftIcon from '../../icons/edit-02.svg';
import readyForExecutionIcon from '../../icons/ready-for-execution.svg';
import reviewIcon from '../../icons/review.svg';
import xCloseIcon from '../../icons/x-close.svg';
import { useRightPanel } from '../../stores';
import { img } from '../../utils/assets';
import type { StepNodeData } from '../../utils/journeyFlowToReactFlow';
import { getStepDisplayTitle } from '../../utils/journeyFlowTypes';
import {
  getPrimaryAgentIdFromStep,
  resolveJourneyStepBadgeStatus,
} from '../../utils/journeyStepBadgeStatus';

const JOURNEY_STEPS_ICON = img('journey-steps.svg');

/** Set to true to show the 3-dots menu when a step node is selected. */
const SHOW_STEP_MENU = false;

/** Set to true to show the add-step-below button when a step node is selected. */
const SHOW_ADD_STEP_BELOW = false;

/**
 * Step node for horizontal linear flow: icon in center, label below, green border,
 * first node D-shape, green checkmark at top-right. Handles left (target) / right (source).
 */
const BADGE_ICON_SIZE = 10;

const StepNode: React.FC<NodeProps> = ({ data: dataProp, selected }) => {
  const { t } = useTranslation('journey');
  const data = dataProp as StepNodeData;
  const stepMenuOptions = useMemo(
    () =>
      [
        { key: 'open', label: t('menu?.open') },
        { key: 'move-to-phase', label: t('menu?.moveToPhase'), hasChevron: true },
        { key: 'map-agent', label: t('menu?.mapAgent') },
        { key: 'execute', label: t('menu?.execute') },
        { key: 'copy', label: t('menu?.copy') },
        { key: 'duplicate', label: t('context?.duplicate') },
        { key: 'deactivate', label: t('menu?.deactivate') },
        { key: 'delete', label: t('context?.delete') },
      ] as const,
    [t]
  );
  const [hovered, setHovered] = useState(false);
  const isFirst = data.isFirst === true;
  const isCompleted = data.isCompleted === true;
  const definitionStatus = typeof data.definitionStatus === 'string' ? data.definitionStatus.trim().toLowerCase() : '';
  const isDraftDefinition = definitionStatus === 'draft';
  const isDefinedDefinition = definitionStatus === 'defined';
  const statusRaw =
    typeof data.status === 'string' ? data.status.trim().toLowerCase() : '';
  const primaryAgentId = getPrimaryAgentIdFromStep(
    data as unknown as Record<string, unknown>,
  );
  const status = resolveJourneyStepBadgeStatus(statusRaw, primaryAgentId);
  const isCurrentStep = data.isCurrentStep === true || status === 'started' || status === 'in_progress';
  const isReady = status === 'ready';
  const isReview = status === 'review';
  const isUnderReview = status === 'under_review' || status === 'under review';
  const isFailed = status === 'failed' || (status.length > 0 && status.endsWith('_failed'));
  const [menuOpen, setMenuOpen] = useState(false);
  const { openStepConfig } = useRightPanel();
  const menuRef = useRef<HTMLDivElement>(null);

  const displayLabel = getStepDisplayTitle(data);

  // Prefer dynamic icon from backend flow_json when present; fall back to default.
  const iconFromData = typeof data.icon === 'string' ? data.icon : undefined;
  const iconSrc =
    iconFromData && iconFromData.startsWith('/')
      ? iconFromData
      : iconFromData
        ? `/images/${iconFromData}`
        : JOURNEY_STEPS_ICON;

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    if (!selected) setMenuOpen(false);
  }, [selected]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current && target && !menuRef.current.contains(target)) {
        closeMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen, closeMenu]);

  const handleMenuAction = useCallback(
    (key: string) => {
      const stepId = data.id;
      const handlers = data as StepNodeData & {
        onCopyStep?: (stepId: string) => void;
        onDuplicateStep?: (stepId: string) => void;
        onDeleteStep?: (stepId: string) => void;
      };
      setMenuOpen(false);
      if (key === 'copy' && stepId) handlers.onCopyStep?.(stepId);
      else if (key === 'duplicate' && stepId) handlers.onDuplicateStep?.(stepId);
      else if (key === 'delete' && stepId) handlers.onDeleteStep?.(stepId);
    },
    [data]
  );

  return (
    <div
      className={`journey-flow-step-node journey-flow-step-node--linear${isFirst ? ' journey-flow-step-node--first' : ''}${selected ? ' journey-flow-step-node--selected' : ''}${menuOpen ? ' journey-flow-step-node--menu-open' : ''}${isCompleted ? ' journey-flow-step-node--completed' : ''}${isCurrentStep && !isCompleted ? ' journey-flow-step-node--in-progress' : ''}${!isCompleted && !isCurrentStep && isReady ? ' journey-flow-step-node--ready' : ''}${!isCompleted && !isCurrentStep && isReview && !isFailed ? ' journey-flow-step-node--not-ready' : ''}${isFailed ? ' journey-flow-step-node--failed' : ''}${hovered ? ' journey-flow-step-node--hovered' : ''}`}
      ref={menuRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="journey-flow-step-handle"
      />
      {/* Overlay: selection border only (no layout gap); visible only when selected */}
      <div
        className={`journey-flow-step-node__outer-wrap${selected ? ' journey-flow-step-node__outer-wrap--selected' : ''}`}
        aria-hidden
      />
      <div
        className="journey-flow-step-node__box"
        onClick={() => {
          // Open StepsList in the canvas/accordion area for this step
          openStepConfig({ stepId: data.id, phaseId: data.phaseId, step: data });
        }}
      >
        <div className="journey-flow-step-node__box-inner">
          {/* Top-center circle: vertical connection point, half above box edge */}
          <svg
            className="journey-flow-step-node__top-circle"
            aria-hidden
            viewBox="0 0 10 10"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="5" cy="5" r="5" />
          </svg>
          {/* Top-right badges:
          - Completed: green checkmark
          - In progress: circular loading icon (orange)
          - Ready: green right-arrow icon
          - Review: orange exclamation
          - Empty/other statuses: no badge
        */}
          {isCompleted && !isFailed && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--completed"
              aria-label={t('badges?.journeyExecuted')}
            >
              <span className="journey-flow-step-node__badge-tooltip">{t('badges?.journeyExecuted')}</span>
              <MdCheck size={BADGE_ICON_SIZE} />
            </div>
          )}
          {!isCompleted && !isCurrentStep && !isFailed && isDraftDefinition && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--draft"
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
          {!isCompleted && !isCurrentStep && !isFailed && !isDraftDefinition && isDefinedDefinition && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--defined"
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
          {!isCompleted && isCurrentStep && !isFailed && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--in-progress"
              aria-label={t('badges?.executionInProgressShort')}
            >
              <span className="journey-flow-step-node__badge-tooltip">{t('badges?.executionInProgressShort')}</span>
              <MdOutlineRefresh size={BADGE_ICON_SIZE} />
            </div>
          )}
          {!isCompleted && !isCurrentStep && isReady && !isFailed && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--ready"
              aria-label={t('badges?.readyForExecutionShort')}
            >
              <span className="journey-flow-step-node__badge-tooltip">{t('badges?.readyForExecutionShort')}</span>
              <img
                src={readyForExecutionIcon}
                alt=""
                width={BADGE_ICON_SIZE}
                height={BADGE_ICON_SIZE}
                className="journey-flow-step-node__badge-icon journey-flow-step-node__badge-icon--white"
              />
            </div>
          )}
          {!isCompleted && !isCurrentStep && isReview && !isFailed && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--not-ready"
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
          {!isCompleted && !isCurrentStep && isUnderReview && !isFailed && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--under-review"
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
          {isFailed && (
            <div
              className="journey-flow-step-node__badge journey-flow-step-node__badge--failed"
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
          {(hovered || selected) && (
            <div className="journey-flow-step-node__hover-icons">
              <button
                type="button"
                className="journey-flow-step-node__menu-trigger nodrag"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((open) => !open);
                }}
                aria-label={t('aria?.stepActions')}
                aria-expanded={menuOpen}
                aria-haspopup="true"
              >
                <MdMoreVert className="journey-flow-step-node__menu-icon" aria-hidden />
              </button>
              <span
                className="journey-flow-step-node__move-icon"
                title={t('aria?.move')}
                onClick={(e) => e.stopPropagation()}
              >
                <img src={img('move.svg')} alt={t('aria?.move')} width={16} height={16} />
              </span>
            </div>
          )}
          <img
            src={iconSrc}
            alt=""
            className="journey-flow-step-node__icon svg-icon"
            width={36}
            height={36}
            aria-hidden
          />
        </div>
      </div>
      <div className="journey-flow-step-node__label-below-wrap">
        <div className="journey-flow-step-node__label-below">
          {isFailed ? t('badges?.cannotBeExecuted') : displayLabel}
        </div>
      </div>
      {menuOpen && SHOW_STEP_MENU && (
        <div
          className="journey-flow-step-node__dropdown nodrag"
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {stepMenuOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className="journey-flow-step-node__dropdown-item"
              role="menuitem"
              onClick={() => handleMenuAction(opt.key)}
            >
              <span>{opt.label}</span>
              {'hasChevron' in opt && opt.hasChevron && (
                <MdChevronRight className="journey-flow-step-node__dropdown-chevron" aria-hidden />
              )}
            </button>
          ))}
        </div>
      )}
      {selected && SHOW_ADD_STEP_BELOW && (
        <button
          type="button"
          className="journey-flow-step-node__add-below nodrag"
          onClick={(e) => {
            e.stopPropagation();
            (data as StepNodeData & { onAddStepBelow?: (stepId: string) => void }).onAddStepBelow?.(
              data.id
            );
          }}
          aria-label={t('actions?.addStepBelow')}
        >
          <MdAdd className="journey-flow-step-node__add-below-icon" aria-hidden />
        </button>
      )}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="journey-flow-step-handle"
      />
    </div>
  );
};

export default StepNode;
