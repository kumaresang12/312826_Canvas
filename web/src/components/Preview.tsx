import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaArrowLeft, FaArrowRight } from 'react-icons/fa';
import { MdCheck } from 'react-icons/md';

import { useStepVisualization } from '../hooks/useStepVisualization';
import { getHtmlFromVisualizationResponse } from '../visualization';
import { useStepProgress } from '../stores';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';
import { isUuid } from '../utils/journeyFlowTypes';

export interface PreviewProps {
  document: StrategyFlowDocument | null;
  /** Journey the steps belong to — forwarded to the visualization fetch layer. */
  journeyId?: string | null;
}

interface StepperStepItem {
  id: string;
  label: string;
  isCompleted: boolean;
  isStarted?: boolean;
  stepIndex: number;
  /** Step UUID for API/cache - from completion event or document step.id */
  stepUuid: string | null;
}

const CHECKMARK_SIZE = 14;
const STEP_WIDTH_PX = 240;
/** Horizontal padding per step in px; must match CSS var(--spacing-sm). */
const STEP_PADDING_X_PX = 8;
/** Scroll by multiple steps per click to balance speed and context. */
const SCROLL_STEPS_PER_CLICK = 2;
const STEP_CONTENT_WIDTH_PX = STEP_WIDTH_PX - 2 * STEP_PADDING_X_PX;
const MAX_VISIBLE_STEPS_WITHOUT_ARROWS = 4;

const Preview: React.FC<PreviewProps> = ({ document: doc, journeyId, journeyId }) => {
  const { t } = useTranslation('chat');
  const steps = doc?.steps ?? [];
  const { completedSteps, startedSteps, stepUuidByStepKey, currentStepId } = useStepProgress();

  const [selectedStepIndex, setSelectedStepIndex] = useState<number>(-1);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const userHasSelectedRef = useRef(false);
  const stepperScrollRef = useRef<HTMLDivElement>(null);

  /** True when stepper content overflows (responsive: arrows needed on small screens) */
  const [stepperOverflowed, setStepperOverflowed] = useState(false);
  /** Scroll state for enabling/disabling left/right arrows */
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Track workflow ID to only reset when switching to a different journey
  const prevWorkflowIdRef = useRef<string | undefined>(undefined);

  const hasSteps = useMemo(() => doc != null && (steps?.length ?? 0) > 0, [doc, steps?.length]);

  /* -------------------- Reset refs on document change -------------------- */

  useEffect(() => {
    const currentWorkflowId = doc?.workflow?.id;

    // Skip if doc is null (temporary during navigation)
    if (!doc) {
      return;
    }

    userHasSelectedRef.current = false;
    prevWorkflowIdRef.current = doc?.workflow?.id;

    setSelectedStepIndex(-1);
    setPreviewError(null);
    setStepperOverflowed(false);
    setCanScrollLeft(false);
    setCanScrollRight(false);
  }, [doc]);

  /* -------------------- Stepper items -------------------- */

  const stepperItems: StepperStepItem[] = useMemo(() => {
    if (!hasSteps) return [];

    return steps.map((step, idx) => {
      const stepKey = `step-${idx + 1}`;
      const stepUuid =
        stepUuidByStepKey[stepKey] ?? (step as { stepUuid?: string }).stepUuid ?? step.id;
      return {
        id: step.id,
        label: step.title,
        isCompleted: completedSteps.includes(stepKey),
        isStarted: startedSteps.includes(stepKey),
        stepIndex: idx,
        stepUuid,
      };
    });
  }, [hasSteps, steps, completedSteps, startedSteps, stepUuidByStepKey]);

  const lastCompletedStepIndex = useMemo(() => {
    return stepperItems.reduce((last, item, index) => (item.isCompleted ? index : last), -1);
  }, [stepperItems]);

  const showStepperArrows =
    stepperItems.length > MAX_VISIBLE_STEPS_WITHOUT_ARROWS || stepperOverflowed;

  const updateScrollState = useCallback(() => {
    const el = stepperScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 0);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
  }, []);

  useEffect(() => {
    const el = stepperScrollRef.current;
    if (!el || !hasSteps) return;

    const checkOverflow = () => {
      const overflowed = el.scrollWidth > el.clientWidth;
      setStepperOverflowed(overflowed);
      const { scrollLeft, scrollWidth, clientWidth } = el;
      setCanScrollLeft(scrollLeft > 0);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
    };

    checkOverflow();
    const ro = new ResizeObserver(checkOverflow);
    ro.observe(el);
    el.addEventListener('scroll', updateScrollState);

    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', updateScrollState);
    };
  }, [hasSteps, stepperItems.length, updateScrollState]);

  const scrollStepper = useCallback(
    (direction: 'left' | 'right') => {
      const el = stepperScrollRef.current;
      if (!el) return;
      const amount = STEP_WIDTH_PX * SCROLL_STEPS_PER_CLICK;
      el.scrollBy({ left: direction === 'left' ? -amount : amount, behavior: 'smooth' });
      requestAnimationFrame(() => updateScrollState());
    },
    [updateScrollState]
  );

  /* -------------------- Auto select latest -------------------- */

  useEffect(() => {
    if (!userHasSelectedRef.current && lastCompletedStepIndex >= 0) {
      setSelectedStepIndex(lastCompletedStepIndex);
    }
  }, [lastCompletedStepIndex]);

  const selectedItem =
    selectedStepIndex >= 0 ? stepperItems[selectedStepIndex] : undefined;
  const displayStepUuid = useMemo(() => {
    const selectedUuid = selectedItem?.stepUuid ?? selectedItem?.id ?? null;
    if (selectedUuid && isUuid(selectedUuid)) {
      return selectedUuid;
    }
    if (currentStepId && isUuid(currentStepId)) {
      return currentStepId;
    }
    return null;
  }, [selectedItem, currentStepId]);

  const {
    resolved: resolvedVisualization,
    isLoading: isFetchingPreview,
    error: visualizationLoadError,
    isEmpty: hasNoVisualization,
  } = useStepVisualization(displayStepUuid, "html", {
    enabled: Boolean(displayStepUuid),
    journeyId,
  });

  const displayedHtml = useMemo(() => {
    const html = getHtmlFromVisualizationResponse(
      resolvedVisualization?.primary ?? null,
    );
    return html && html.length > 0 ? html : null;
  }, [resolvedVisualization]);

  const handleStepClick = useCallback((item: StepperStepItem, index: number) => {
    if (!item.isCompleted) return;

    userHasSelectedRef.current = true;
    setSelectedStepIndex(index);
    setPreviewError(null);
  }, []);

  /* -------------------- Render -------------------- */

  const renderContent = () => {
    const activeError = previewError ?? visualizationLoadError;
    if (activeError) {
      return (
        <div className="preview__error">
          <Typography variant="h4" as="p" className="preview__error-title">
            {t('stepPreview?.visualizationFailed')}
          </Typography>
          <Typography variant="body-md" as="p" className="preview__error-detail">
            {activeError}
          </Typography>
          <Typography variant="caption" as="p" className="preview__error-hint">
            {t('stepPreview?.selectAnotherStep')}
          </Typography>
        </div>
      );
    }

    // Visualization content: show when we have HTML for the selected step (cache or current previewHtml)
    if (displayedHtml) {
      return (
        <div
          className="preview__visualization"
          key={displayStepUuid ?? 'viz'}
          dangerouslySetInnerHTML={{ __html: displayedHtml }}
        />
      );
    }

    // Loading: only when we're fetching and the selected step has no content yet
    if (isFetchingPreview) {
      return (
        <div className="preview__loading">
          <EllipseLoader size={64} speed={2} />
        </div>
      );
    }

    // Empty / analyzing: show loader until step execution and visualization updates
    return (
      <div className="preview__empty-state">
        <EllipseLoader size={64} speed={2} />
      </div>
    );
  };

  return (
    <div className="preview">
      {hasSteps && (
        <div
          className={`preview__stepper-wrapper ${showStepperArrows ? 'preview__stepper-wrapper--with-arrows' : ''}`}
        >
          {showStepperArrows && (
            <button
              type="button"
              className="preview__stepper-arrow preview__stepper-arrow--left"
              onClick={() => scrollStepper('left')}
              disabled={!canScrollLeft}
              aria-label={t('stepPreview?.scrollStepsLeft')}
            >
              <FaArrowLeft size={16} aria-hidden />
            </button>
          )}
          <div ref={stepperScrollRef} className="preview__stepper-scroll">
            <div
              className="preview__stepper"
              style={{ minWidth: `${stepperItems.length * STEP_WIDTH_PX}px` }}
            >
              {stepperItems.map((item, index) => {
                const isCompleted = item.isCompleted;
                const isStarted = item.isStarted ?? false;
                const isInProgress = isStarted && !isCompleted;
                const isFuture = !isStarted;
                const isActive = selectedStepIndex === index;
                // Green line logic - commented out, all lines stay gray for now
                // const nextStep = stepperItems[index + 1];
                // const hasGreenLine = isCompleted && nextStep && nextStep.isStarted;
                return (
                  <div
                    key={`${item.id}-${index}`}
                    className={`preview__step ${
                      isCompleted ? 'preview__step--completed preview__step--clickable' : ''
                    } ${isInProgress ? 'preview__step--in-progress' : ''} ${
                      isFuture ? 'preview__step--future' : ''
                    } ${isActive ? 'preview__step--active' : ''}`} // comment out green line for now: ${hasGreenLine ? 'preview__step--green-line' : ''}
                    role={isCompleted ? 'button' : undefined}
                    tabIndex={isCompleted ? 0 : -1}
                    onClick={() => handleStepClick(item, index)}
                    onKeyDown={(e) => {
                      if (!isCompleted) return;
                      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
                        e.preventDefault();
                        handleStepClick(item, index);
                      }
                    }}
                  >
                    <div className="preview__circle">
                      {isCompleted && <MdCheck size={CHECKMARK_SIZE} />}
                    </div>
                    <Typography variant="caption" as="span" className="preview__label">
                      {item.label}
                    </Typography>
                  </div>
                );
              })}
            </div>
            {/* Active step underline: same width as stepper, aligned with wrapper bottom border */}
            {selectedStepIndex >= 0 && (
              <div
                className="preview__stepper-active-bar"
                style={{ minWidth: stepperItems.length * STEP_WIDTH_PX }}
                aria-hidden
              >
                <div
                  className="preview__stepper-active-bar__fill"
                  style={{
                    width: STEP_CONTENT_WIDTH_PX,
                    left: selectedStepIndex * STEP_WIDTH_PX + STEP_PADDING_X_PX,
                  }}
                />
              </div>
            )}
          </div>
          {showStepperArrows && (
            <button
              type="button"
              className="preview__stepper-arrow preview__stepper-arrow--right"
              onClick={() => scrollStepper('right')}
              disabled={!canScrollRight}
              aria-label={t('stepPreview?.scrollStepsRight')}
            >
              <FaArrowRight size={16} aria-hidden />
            </button>
          )}
        </div>
      )}

      <div className="preview__html-container">{renderContent()}</div>
    </div>
  );
};

export default Preview;
