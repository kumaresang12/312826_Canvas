import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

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

export interface StepProgressContextValue {
  completedSteps: string[];
  startedSteps: string[];
  stepUuidByStepKey: Record<string, string>;
  currentStepId: string | null;
  /** Reset progress when document changes (e.g. new journey loaded). */
  resetProgress: () => void;
}

const StepProgressContext = createContext<StepProgressContextValue | undefined>(undefined);

export const StepProgressProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [startedSteps, setStartedSteps] = useState<string[]>([]);
  const [stepUuidByStepKey, setStepUuidByStepKey] = useState<Record<string, string>>({});
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);

  const resetProgress = useCallback(() => {
    setCompletedSteps([]);
    setStartedSteps([]);
    setStepUuidByStepKey({});
    setCurrentStepId(null);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LLMSystemEventDetail>).detail;
      if (!detail?.event) return;

      const match = detail.event.match(/step\s*[:_]?\s*(\d+)_(started|in_progress|completed)/i);
      if (!match) return;

      const stepNumber = parseInt(match[1], 10);
      const stepKey = `step-${stepNumber}`;
      const eventType = match[2].toLowerCase();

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

      setStartedSteps((prev) => (prev.includes(stepKey) ? prev : [...prev, stepKey]));

      if (eventType === 'completed') {
        setCompletedSteps((prev) => (prev.includes(stepKey) ? prev : [...prev, stepKey]));
      }
    };

    window.addEventListener(LLM_SYSTEM_EVENT, handler);
    return () => window.removeEventListener(LLM_SYSTEM_EVENT, handler);
  }, []);

  const value: StepProgressContextValue = {
    completedSteps,
    startedSteps,
    stepUuidByStepKey,
    currentStepId,
    resetProgress,
  };

  return <StepProgressContext.Provider value={value}>{children}</StepProgressContext.Provider>;
};

export function useStepProgress(): StepProgressContextValue {
  const context = useContext(StepProgressContext);
  if (context === undefined) {
    throw new Error('useStepProgress must be used within a StepProgressProvider');
  }
  return context;
}
