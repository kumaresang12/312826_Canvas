import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MdCheck } from 'react-icons/md';

import type { AgentPreviewResponse } from '../api/session-api';
import { useGetAgentPreview } from '../api/session-api';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';

/** Extract HTML from visualization API response (data or raw_output). */
function getHtmlFromPreviewResponse(
  response: AgentPreviewResponse | null | undefined
): string | null {
  if (!response || typeof response !== 'object') {
    return null;
  }
  const data = response.data as Record<string, unknown> | undefined;
  const raw = response.raw_output as Record<string, unknown> | undefined;

  // Primary: data.visualization_output (standard API shape)
  const fromData =
    (data?.visualization_output as string) ??
    (data?.html as string) ??
    (data?.content as string) ??
    (data?.output as string);
  if (typeof fromData === 'string' && fromData.length > 0) {
    return fromData;
  }

  // Fallback: raw_output (various backend shapes)
  const result = raw?.result as Record<string, unknown> | undefined;
  const fromRaw =
    (raw?.visualization_output as string) ??
    (raw?.html as string) ??
    (raw?.content as string) ??
    (raw?.output as string) ??
    (raw?.step_output as string) ??
    (result?.output as string);
  if (typeof fromRaw === 'string' && fromRaw.length > 0) {
    return fromRaw;
  }

  // Fallback: top-level (some APIs return visualization_output or html at root)
  const fromRoot =
    (response as Record<string, unknown>)?.visualization_output ??
    (response as Record<string, unknown>)?.html ??
    (response as Record<string, unknown>)?.content;
  if (typeof fromRoot === 'string' && fromRoot.length > 0) {
    return fromRoot;
  }

  return null;
}

const LLM_SYSTEM_EVENT = 'llm-system-event';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (s: string | undefined | null) =>
  typeof s === 'string' && s.length > 0 && UUID_REGEX.test(s);

type LLMSystemEventDetail = {
  event?: string;
  step_id?: string;
  step_uuid?: string;
  stepUuid?: string;
  step_UUID?: string;
  [key: string]: unknown;
};

export interface PreviewProps {
  document: StrategyFlowDocument | null;
}

interface StepperStepItem {
  id: string;
  label: string;
  isCompleted: boolean;
  stepIndex: number;
  /** Step UUID for API/cache - from completion event or document step.id */
  stepUuid: string | null;
}

const START_STEP_NAME = 'Start';
const CHECKMARK_SIZE = 16;

const Preview: React.FC<PreviewProps> = ({ document: doc }) => {
  const steps = doc?.steps ?? [];

  const getAgentPreview = useGetAgentPreview();

  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [stepUuidByStepKey, setStepUuidByStepKey] = useState<Record<string, string>>({});
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);
  const [selectedStepIndex, setSelectedStepIndex] = useState<number>(-1);

  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  /** Which step UUID the current previewHtml belongs to (so we can show it when that step is selected) */
  const previewStepIdRef = useRef<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [isFetchingPreview, setIsFetchingPreview] = useState(false);

  const visualizationCache = useRef<Record<string, string>>({});
  const attemptedFetchRef = useRef<Set<string>>(new Set());
  const failedFetchCount = useRef<Record<string, number>>({});
  const userHasSelectedRef = useRef(false);

  const hasSteps = useMemo(() => doc != null && (steps?.length ?? 0) > 0, [doc, steps?.length]);

  /* -------------------- Reset refs on document change -------------------- */

  useEffect(() => {
    visualizationCache.current = {};
    attemptedFetchRef.current = new Set();
    failedFetchCount.current = {};
    userHasSelectedRef.current = false;
    setCompletedSteps([]);
    setStepUuidByStepKey({});
    setCurrentStepId(null);
    setSelectedStepIndex(-1);
    setPreviewHtml(null);
    previewStepIdRef.current = null;
    setPreviewError(null);
  }, [doc]);

  /* -------------------- Start step init -------------------- */

  useEffect(() => {
    if (hasSteps) {
      setCompletedSteps((prev) =>
        prev.includes(START_STEP_NAME) ? prev : [START_STEP_NAME, ...prev]
      );
    }
  }, [hasSteps]);

  /* -------------------- Listen for step completion via llm-system-event -------------------- */

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LLMSystemEventDetail>).detail;
      if (!detail?.event?.endsWith('_completed')) return;

      // Match common step completion formats from backend:
      //   "step1_completed", "step_1_completed", "Step: 1_completed", "STEP 1_COMPLETED", etc.
      const match = detail.event.match(/step\s*[:_]?\s*(\d+)_completed/i);
      if (!match) {
        console.warn('LLM system event did not match expected step completion format', {
          event: detail.event,
        });
        return;
      }

      const stepNumber = parseInt(match[1], 10);
      const stepKey = `step-${stepNumber}`;

      const stepUuid =
        detail.step_UUID ??
        detail.stepUuid ??
        detail.step_uuid ??
        (isUuid(detail.step_id) ? detail.step_id : null) ??
        null;
      setCurrentStepId(stepUuid);
      if (stepUuid && isUuid(stepUuid)) {
        setStepUuidByStepKey((prev) => ({ ...prev, [stepKey]: stepUuid }));
      }

      setCompletedSteps((prev) => (prev.includes(stepKey) ? prev : [...prev, stepKey]));
    };

    window.addEventListener(LLM_SYSTEM_EVENT, handler);
    return () => window.removeEventListener(LLM_SYSTEM_EVENT, handler);
  }, []);

  /* -------------------- Stepper items -------------------- */

  const stepperItems: StepperStepItem[] = useMemo(() => {
    if (!hasSteps) return [];

    return [
      {
        id: 'start',
        label: START_STEP_NAME,
        isCompleted: completedSteps.includes(START_STEP_NAME),
        stepIndex: 0,
        stepUuid: null,
      },
      ...steps.map((step, idx) => {
        const stepKey = `step-${idx + 1}`;
        const stepUuid =
          stepUuidByStepKey[stepKey] ?? (step as { stepUuid?: string }).stepUuid ?? step.id;
        return {
          id: step.id,
          label: step.title,
          isCompleted: completedSteps.includes(stepKey),
          stepIndex: idx + 1,
          stepUuid,
        };
      }),
    ];
  }, [hasSteps, steps, completedSteps, stepUuidByStepKey]);

  const lastCompletedStepIndex = useMemo(() => {
    return stepperItems.reduce((last, item, index) => (item.isCompleted ? index : last), -1);
  }, [stepperItems]);

  // Calculate green line percentage for progress indicator
  const greenLinePercentage = useMemo(() => {
    if (lastCompletedStepIndex < 0 || stepperItems.length === 0) return 0;
    if (lastCompletedStepIndex === stepperItems.length - 1) return 100;

    // Line extends to center of last completed step
    const centerOfLastCompleted = (lastCompletedStepIndex + 0.5) / stepperItems.length;
    return centerOfLastCompleted * 100;
  }, [lastCompletedStepIndex, stepperItems.length]);

  /* -------------------- Auto select latest -------------------- */

  useEffect(() => {
    if (!userHasSelectedRef.current && lastCompletedStepIndex >= 0) {
      setSelectedStepIndex(lastCompletedStepIndex);
    }
  }, [lastCompletedStepIndex]);

  /* -------------------- Fetch preview (NO LOOP) -------------------- */

  useEffect(() => {
    if (!currentStepId) return;
    if (!isUuid(currentStepId)) return;

    // already fetched or attempted
    if (visualizationCache.current[currentStepId] || attemptedFetchRef.current.has(currentStepId)) {
      return;
    }

    // Max retry limit: prevent excessive API calls for consistently failing requests
    const MAX_RETRIES = 3;
    const retryCount = failedFetchCount.current[currentStepId] || 0;
    if (retryCount >= MAX_RETRIES) {
      return;
    }

    attemptedFetchRef.current.add(currentStepId);

    const fetchData = async () => {
      try {
        setIsFetchingPreview(true);
        setPreviewError(null);

        const response = await getAgentPreview(currentStepId);
        const html = getHtmlFromPreviewResponse(response);

        if (!html) {
          throw new Error('Visualization failed');
        }

        visualizationCache.current[currentStepId] = html;
        previewStepIdRef.current = currentStepId;
        setPreviewHtml(html);
        // Reset retry count on success
        failedFetchCount.current[currentStepId] = 0;
      } catch (err) {
        attemptedFetchRef.current.delete(currentStepId);
        previewStepIdRef.current = null;
        setPreviewHtml(null);
        setPreviewError(err instanceof Error ? err.message : 'Unable to load visualization');
        // Increment retry count on failure
        failedFetchCount.current[currentStepId] = retryCount + 1;
      } finally {
        setIsFetchingPreview(false);
      }
    };

    fetchData();
  }, [currentStepId, getAgentPreview]);

  /* -------------------- Step click (navigate back to previous steps) -------------------- */

  const fetchVisualizationForStep = useCallback(
    async (stepUuid: string) => {
      if (!stepUuid || !isUuid(stepUuid)) return;
      // Always prefer cache: avoid API call when we already have HTML for this step
      const cached = visualizationCache.current[stepUuid];
      if (cached) {
        previewStepIdRef.current = stepUuid;
        setPreviewHtml(cached);
        setPreviewError(null);
        return;
      }
      try {
        setIsFetchingPreview(true);
        setPreviewError(null);

        const response = await getAgentPreview(stepUuid);
        const html = getHtmlFromPreviewResponse(response);

        if (!html) {
          throw new Error('Visualization not available');
        }

        // Always update state when fetch succeeds
        visualizationCache.current[stepUuid] = html;
        previewStepIdRef.current = stepUuid;
        setPreviewHtml(html);
      } catch (err) {
        setPreviewError(
          err instanceof Error ? err.message : 'Unable to load visualization for this step'
        );
        setPreviewHtml(null);
      } finally {
        setIsFetchingPreview(false);
      }
    },
    [getAgentPreview]
  );

  const handleStepClick = useCallback(
    (item: StepperStepItem, index: number) => {
      if (!item.isCompleted) return;

      userHasSelectedRef.current = true;
      setSelectedStepIndex(index);
      setPreviewError(null);

      if (item.id === 'start') {
        previewStepIdRef.current = null;
        setPreviewHtml(null);
        return;
      }

      const stepUuid = item.stepUuid ?? item.id;
      const cached = visualizationCache.current[stepUuid];

      if (cached) {
        previewStepIdRef.current = stepUuid;
        setPreviewHtml(cached);
      } else if (stepUuid && isUuid(stepUuid)) {
        fetchVisualizationForStep(stepUuid);
      } else {
        setPreviewHtml(null);
      }
    },
    [fetchVisualizationForStep]
  );

  /* -------------------- Render -------------------- */

  const isStartStepSelected =
    selectedStepIndex >= 0 && stepperItems[selectedStepIndex]?.id === 'start';

  // Resolve displayed HTML for the *selected* step: prefer cache, then previewHtml if it's for this step
  const selectedItem = selectedStepIndex >= 0 ? stepperItems[selectedStepIndex] : undefined;
  const selectedStepUuid = selectedItem?.stepUuid ?? selectedItem?.id;
  const displayedHtml =
    selectedStepUuid && isUuid(selectedStepUuid)
      ? (visualizationCache.current[selectedStepUuid] ??
        (previewStepIdRef.current === selectedStepUuid ? previewHtml : null))
      : null;

  const renderContent = () => {
    // Start step: always show journey started message (no loader, no error)
    if (isStartStepSelected) {
      return (
        <div className="preview__journey-started">
          <Typography variant="h3" as="h2" className="preview__journey-started-title">
            Your journey has started
          </Typography>
          <Typography variant="body-md" as="p" className="preview__journey-started-message">
            Select a step above to view its visualization as agents analyze your strategy.
          </Typography>
        </div>
      );
    }

    // Error: show failure message (prioritized over loader so failed fetches are visible)
    if (previewError) {
      return (
        <div className="preview__error">
          <Typography variant="h4" as="p" className="preview__error-title">
            Visualization failed
          </Typography>
          <Typography variant="body-md" as="p" className="preview__error-detail">
            {previewError}
          </Typography>
          <Typography variant="caption" as="p" className="preview__error-hint">
            Select another step or try again later.
          </Typography>
        </div>
      );
    }

    // Visualization content: show when we have HTML for the selected step (cache or current previewHtml)
    if (displayedHtml) {
      return (
        <div
          className="preview__visualization"
          key={selectedStepUuid ?? 'viz'}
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

    // Empty / analyzing
    return (
      <div className="preview__empty-state">
        <Typography variant="body-md" as="p">
          AI Agents Are Analyzing Your Strategy
        </Typography>
      </div>
    );
  };

  return (
    <div className="preview">
      {hasSteps && (
        <div className="preview__stepper-scroll">
          <div
            className="preview__stepper"
            style={
              {
                minWidth: `${stepperItems.length * 250}px`,
                '--green-line-percentage': `${greenLinePercentage}%`,
              } as React.CSSProperties
            }
          >
            {stepperItems.map((item, index) => (
              <div
                key={`${item.id}-${index}`}
                className={`preview__step ${
                  item.isCompleted ? 'preview__step--completed preview__step--clickable' : ''
                } ${selectedStepIndex === index ? 'preview__step--active' : ''}`}
                onClick={() => handleStepClick(item, index)}
              >
                <div className="preview__circle">
                  <MdCheck size={CHECKMARK_SIZE} />
                </div>

                <Typography variant="caption" as="span" className="preview__label">
                  {item.label}
                </Typography>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="preview__html-container">{renderContent()}</div>
    </div>
  );
};

export default Preview;
