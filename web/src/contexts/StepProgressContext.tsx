import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { isUuid } from '../utils/journeyFlowTypes';

const LLM_SYSTEM_EVENT = 'llm-system-event';
const STORAGE_KEY_PREFIX = 'journey-step-progress';

type LLMSystemEventDetail = {
  event?: string;
  step_id?: string;
  step_uuid?: string;
  stepUuid?: string;
  step_UUID?: string;
  [key: string]: unknown;
};

interface StoredProgressState {
  completedSteps: string[];
  startedSteps: string[];
  stepUuidByStepKey: Record<string, string>;
  currentStepId: string | null;
  currentStartedStepKey: string | null;
}

export interface StepProgressContextValue {
  completedSteps: string[];
  startedSteps: string[];
  stepUuidByStepKey: Record<string, string>;
  currentStepId: string | null;
  /** Step key (e.g. "step-1") that last received Step: N_started / in_progress – show orange badge on journey. */
  currentStartedStepKey: string | null;
  /** Reset progress when document changes (e.g. new journey loaded). */
  resetProgress: () => void;
}

const StepProgressContext = createContext<StepProgressContextValue | undefined>(undefined);

const STORAGE_KEY_SINGLE = `${STORAGE_KEY_PREFIX}-current`;

/** Load progress state from localStorage using a single key */
function loadProgressFromStorageSimple(): StoredProgressState | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_SINGLE);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (error) {
    console.error('Failed to load step progress from localStorage:', error);
  }
  return null;
}

/** Save progress state to localStorage using a single key */
function saveProgressToStorageSimple(state: StoredProgressState): void {
  try {
    const data = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY_SINGLE, data);
  } catch (error) {
    console.error('Failed to save step progress to localStorage:', error);
  }
}

/** Clear progress state from localStorage */
function clearProgressFromStorageSimple(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_SINGLE);
  } catch (error) {
    console.error('Failed to clear step progress from localStorage:', error);
  }
}

export const StepProgressProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Load state from localStorage once during initialization
  const initialState = loadProgressFromStorageSimple();

  const [completedSteps, setCompletedSteps] = useState<string[]>(
    initialState?.completedSteps ?? []
  );
  const [startedSteps, setStartedSteps] = useState<string[]>(initialState?.startedSteps ?? []);
  const [stepUuidByStepKey, setStepUuidByStepKey] = useState<Record<string, string>>(
    initialState?.stepUuidByStepKey ?? {}
  );
  const [currentStepId, setCurrentStepId] = useState<string | null>(
    initialState?.currentStepId ?? null
  );
  const [currentStartedStepKey, setCurrentStartedStepKey] = useState<string | null>(
    initialState?.currentStartedStepKey ?? null
  );

  // Flag to prevent saving during reset
  const isResettingRef = useRef(false);

  // Refs to track latest state values (for saving)
  const completedStepsRef = useRef(completedSteps);
  const startedStepsRef = useRef(startedSteps);
  const stepUuidByStepKeyRef = useRef(stepUuidByStepKey);
  const currentStepIdRef = useRef(currentStepId);
  const currentStartedStepKeyRef = useRef(currentStartedStepKey);

  // Update refs whenever state changes
  useEffect(() => {
    completedStepsRef.current = completedSteps;
    startedStepsRef.current = startedSteps;
    stepUuidByStepKeyRef.current = stepUuidByStepKey;
    currentStepIdRef.current = currentStepId;
    currentStartedStepKeyRef.current = currentStartedStepKey;

    // Skip saving during reset to prevent re-creating the localStorage key
    if (isResettingRef.current) {
      return;
    }

    // Save using current ref values to ensure we get the latest
    const state: StoredProgressState = {
      completedSteps: completedStepsRef.current,
      startedSteps: startedStepsRef.current,
      stepUuidByStepKey: stepUuidByStepKeyRef.current,
      currentStepId: currentStepIdRef.current,
      currentStartedStepKey: currentStartedStepKeyRef.current,
    };
    saveProgressToStorageSimple(state);
  }, [completedSteps, startedSteps, stepUuidByStepKey, currentStepId, currentStartedStepKey]);

  const resetProgress = useCallback(() => {
    isResettingRef.current = true;
    setCompletedSteps([]);
    setStartedSteps([]);
    setStepUuidByStepKey({});
    setCurrentStepId(null);
    setCurrentStartedStepKey(null);
    clearProgressFromStorageSimple();
    // Reset flag after state updates complete
    setTimeout(() => {
      isResettingRef.current = false;
    }, 0);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LLMSystemEventDetail>).detail;

      if (!detail?.event) {
        return;
      }

      const eventString = detail.event;
      const match = eventString.match(/step\s*[:_]?\s*(\d+)_(started|in_progress|completed)/i);

      if (!match) {
        return;
      }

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

      if (eventType === 'started' || eventType === 'in_progress') {
        setCurrentStartedStepKey(stepKey);
      }

      if (eventType === 'completed') {
        setCompletedSteps((prev) => (prev.includes(stepKey) ? prev : [...prev, stepKey]));
        setCurrentStartedStepKey((prev) => (prev === stepKey ? null : prev));
      }
    };

    window.addEventListener(LLM_SYSTEM_EVENT, handler);
    return () => {
      window.removeEventListener(LLM_SYSTEM_EVENT, handler);
    };
  }, []);

  const value: StepProgressContextValue = {
    completedSteps,
    startedSteps,
    stepUuidByStepKey,
    currentStepId,
    currentStartedStepKey,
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
