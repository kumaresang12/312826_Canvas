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
    console.log('[StepProgress] Loading from localStorage, has data:', !!stored);
    if (stored) {
      const parsed = JSON.parse(stored);
      console.log('[StepProgress] Loaded data:', parsed);
      return parsed;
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
    console.log('[StepProgress] Saved to localStorage, completedSteps:', state.completedSteps);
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
  // Track mount/unmount
  useEffect(() => {
    console.log('[StepProgress] Provider MOUNTED');
    // Log what's currently in localStorage
    const currentStored = localStorage.getItem(STORAGE_KEY_SINGLE);
    console.log('[StepProgress] localStorage raw value on mount:', currentStored);
    return () => {
      console.log('[StepProgress] Provider UNMOUNTED');
    };
  }, []);

  // Initialize state from localStorage (load once)
  const [completedSteps, setCompletedSteps] = useState<string[]>(() => {
    const stored = loadProgressFromStorageSimple();
    console.log('[StepProgress] Initializing completedSteps:', stored?.completedSteps ?? []);
    return stored?.completedSteps ?? [];
  });
  const [startedSteps, setStartedSteps] = useState<string[]>(() => {
    const stored = loadProgressFromStorageSimple();
    console.log('[StepProgress] Initializing startedSteps:', stored?.startedSteps ?? []);
    return stored?.startedSteps ?? [];
  });
  const [stepUuidByStepKey, setStepUuidByStepKey] = useState<Record<string, string>>(() => {
    const stored = loadProgressFromStorageSimple();
    return stored?.stepUuidByStepKey ?? {};
  });
  const [currentStepId, setCurrentStepId] = useState<string | null>(() => {
    const stored = loadProgressFromStorageSimple();
    return stored?.currentStepId ?? null;
  });
  const [currentStartedStepKey, setCurrentStartedStepKey] = useState<string | null>(() => {
    const stored = loadProgressFromStorageSimple();
    return stored?.currentStartedStepKey ?? null;
  });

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

    // Save using current ref values to ensure we get the latest
    const state: StoredProgressState = {
      completedSteps: completedStepsRef.current,
      startedSteps: startedStepsRef.current,
      stepUuidByStepKey: stepUuidByStepKeyRef.current,
      currentStepId: currentStepIdRef.current,
      currentStartedStepKey: currentStartedStepKeyRef.current,
    };
    console.log('[StepProgress] Saving state (from refs):', state);
    saveProgressToStorageSimple(state);
  }, [completedSteps, startedSteps, stepUuidByStepKey, currentStepId, currentStartedStepKey]);

  const resetProgress = useCallback(() => {
    console.log('[StepProgress] ⚠️ RESET PROGRESS CALLED - clearing all state!');
    console.trace('[StepProgress] Reset called from:');
    setCompletedSteps([]);
    setStartedSteps([]);
    setStepUuidByStepKey({});
    setCurrentStepId(null);
    setCurrentStartedStepKey(null);
    clearProgressFromStorageSimple();
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LLMSystemEventDetail>).detail;
      console.log('[StepProgress] Raw event detail:', JSON.stringify(detail));

      if (!detail?.event) {
        console.log('[StepProgress] No event field in detail');
        return;
      }

      const eventString = detail.event;
      console.log('[StepProgress] Event string:', eventString);

      const match = eventString.match(/step\s*[:_]?\s*(\d+)_(started|in_progress|completed)/i);
      console.log('[StepProgress] Regex match result:', match);

      if (!match) {
        console.log('[StepProgress] Event did not match regex pattern');
        return;
      }

      const stepNumber = parseInt(match[1], 10);
      const stepKey = `step-${stepNumber}`;
      const eventType = match[2].toLowerCase();

      console.log(
        '[StepProgress] Parsed - stepNumber:',
        stepNumber,
        'stepKey:',
        stepKey,
        'eventType:',
        eventType
      );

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

      setStartedSteps((prev) => {
        const newSteps = prev.includes(stepKey) ? prev : [...prev, stepKey];
        console.log('[StepProgress] Updated startedSteps:', newSteps);
        return newSteps;
      });

      if (eventType === 'started' || eventType === 'in_progress') {
        console.log('[StepProgress] Step started/in_progress:', stepKey);
        setCurrentStartedStepKey(stepKey);
      }

      if (eventType === 'completed') {
        console.log('[StepProgress] Step completed - adding to completedSteps:', stepKey);
        setCompletedSteps((prev) => {
          const newSteps = prev.includes(stepKey) ? prev : [...prev, stepKey];
          console.log('[StepProgress] Updated completedSteps:', newSteps);
          return newSteps;
        });
        setCurrentStartedStepKey((prev) => (prev === stepKey ? null : prev));
      }
    };

    console.log('[StepProgress] Event listener attached');
    window.addEventListener(LLM_SYSTEM_EVENT, handler);
    return () => {
      console.log('[StepProgress] Event listener removed');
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
