import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

/** Input shape for seeding progress from chat session API (journey_step_statuses). */
export interface JourneyStepStatusForProgress {
  step_index: number;
  status: string;
  step_uuid?: string;
}

export interface StepProgressStore {
  /** Current session ID that owns this progress state */
  currentSessionId: string | null;
  completedSteps: string[];
  startedSteps: string[];
  failedSteps: string[];
  stepUuidByStepKey: Record<string, string>;
  currentStepId: string | null;
  currentStartedStepKey: string | null;
  /** True when an execute stream ended without journey_run_completed — resume is available. */
  journeyInterrupted: boolean;
  setJourneyInterrupted: (value: boolean) => void;
  /** Reset progress and optionally set new session ID */
  resetProgress: (sessionId?: string | null) => void;
  /**
   * Seed step progress from session API journey_step_statuses (e.g. when opening a recent chat).
   * Maps step_index to step-N keys; sets completedSteps and currentStartedStepKey.
   */
  setProgressFromJourneyStepStatuses: (
    statuses: JourneyStepStatusForProgress[],
    sessionId?: string | null
  ) => void;
  /** Internal setters used by the event listener. */
  _setCompletedSteps: (fn: (prev: string[]) => string[]) => void;
  _setStartedSteps: (fn: (prev: string[]) => string[]) => void;
  _setFailedSteps: (fn: (prev: string[]) => string[]) => void;
  _setStepUuidByStepKey: (fn: (prev: Record<string, string>) => Record<string, string>) => void;
  _setCurrentStepId: (id: string | null) => void;
  _setCurrentStartedStepKey: (key: string | null) => void;
}

export const useStepProgressStore = create<StepProgressStore>()((set) => ({
  currentSessionId: null,
  completedSteps: [],
  startedSteps: [],
  failedSteps: [],
  stepUuidByStepKey: {},
  currentStepId: null,
  currentStartedStepKey: null,
  journeyInterrupted: false,

  setJourneyInterrupted: (value) => set({ journeyInterrupted: value }),

  resetProgress: (sessionId = null) => {
    const normalizedSessionId = sessionId ? String(sessionId).trim() : null;
    set({
      currentSessionId: normalizedSessionId,
      completedSteps: [],
      startedSteps: [],
      failedSteps: [],
      stepUuidByStepKey: {},
      currentStepId: null,
      currentStartedStepKey: null,
      journeyInterrupted: false,
    });
  },

  setProgressFromJourneyStepStatuses: (statuses, sessionId = null) => {
    set((state) => {
      // Normalize session IDs for comparison (trim whitespace and ensure string type)
      const normalizedProvidedId = sessionId ? String(sessionId).trim() : null;
      const normalizedCurrentId = state.currentSessionId
        ? String(state.currentSessionId).trim()
        : null;

      // If switching to a different session, reset and apply new session's progress
      if (
        normalizedProvidedId &&
        normalizedCurrentId &&
        normalizedProvidedId !== normalizedCurrentId
      ) {
        // Process the new session's statuses
        const normalizeStatus = (value: string) => String(value).trim().toLowerCase();
        const completedStepKeys: string[] = [];
        const failedStepKeys: string[] = [];
        const newStepUuidByStepKey: Record<string, string> = {};

        statuses.forEach((item) => {
          const stepKey = `step-${item.step_index}`;
          const normalizedStatus = normalizeStatus(item.status);

          if (normalizedStatus === 'completed') {
            completedStepKeys.push(stepKey);
          } else if (
            normalizedStatus === 'failed' ||
            normalizedStatus === 'blocked' ||
            normalizedStatus.endsWith('_failed') ||
            normalizedStatus.endsWith('_blocked')
          ) {
            failedStepKeys.push(stepKey);
          }

          if (item.step_uuid) {
            newStepUuidByStepKey[stepKey] = item.step_uuid;
          }
        });

        const inProgress = statuses.find(
          (item) =>
            normalizeStatus(item.status) === 'in_progress' || normalizeStatus(item.status) === 'started'
        );
        const startedStepKey = inProgress ? `step-${inProgress.step_index}` : null;

        return {
          currentSessionId: normalizedProvidedId,
          completedSteps: completedStepKeys,
          startedSteps: startedStepKey ? [startedStepKey] : [],
          failedSteps: failedStepKeys,
          stepUuidByStepKey: newStepUuidByStepKey,
          currentStepId: null,
          currentStartedStepKey: startedStepKey,
        };
      }

      // Same session or initial load - process statuses normally
      const normalizeStatus = (value: string) => String(value).trim().toLowerCase();
      const completedStepKeys: string[] = [];
      const failedStepKeys: string[] = [];
      const stepUuidByStepKey = { ...state.stepUuidByStepKey };
      statuses.forEach((item) => {
        const stepKey = `step-${item.step_index}`;
        const normalizedStatus = normalizeStatus(item.status);

        if (normalizedStatus === 'completed') {
          completedStepKeys.push(stepKey);
        } else if (
          normalizedStatus === 'failed' ||
          normalizedStatus === 'blocked' ||
          normalizedStatus.endsWith('_failed') ||
          normalizedStatus.endsWith('_blocked')
        ) {
          failedStepKeys.push(stepKey);
        }

        if (item.step_uuid) {
          stepUuidByStepKey[stepKey] = item.step_uuid;
        }
      });
      const inProgress = statuses.find(
        (item) =>
          normalizeStatus(item.status) === 'in_progress' || normalizeStatus(item.status) === 'started'
      );
      const startedStepKey = inProgress ? `step-${inProgress.step_index}` : null;
      return {
        currentSessionId:
          normalizedProvidedId !== null ? normalizedProvidedId : normalizedCurrentId,
        completedSteps: completedStepKeys,
        startedSteps: startedStepKey ? [startedStepKey] : [],
        failedSteps: failedStepKeys,
        stepUuidByStepKey,
        currentStepId: state.currentStepId, // Preserve current step ID for live execution tracking
        currentStartedStepKey: startedStepKey,
      };
    });
  },

  _setCompletedSteps: (fn) => set((s) => ({ completedSteps: fn(s.completedSteps) })),
  _setStartedSteps: (fn) => set((s) => ({ startedSteps: fn(s.startedSteps) })),
  _setFailedSteps: (fn) => set((s) => ({ failedSteps: fn(s.failedSteps) })),
  _setStepUuidByStepKey: (fn) => set((s) => ({ stepUuidByStepKey: fn(s.stepUuidByStepKey) })),
  _setCurrentStepId: (id) => set({ currentStepId: id }),
  _setCurrentStartedStepKey: (key) => set({ currentStartedStepKey: key }),
}));

/** Hook that matches the previous useStepProgress API (no internal setters exposed). */
export function useStepProgress(): Pick<
  StepProgressStore,
  | 'completedSteps'
  | 'startedSteps'
  | 'failedSteps'
  | 'stepUuidByStepKey'
  | 'currentStepId'
  | 'currentStartedStepKey'
  | 'resetProgress'
  | 'journeyInterrupted'
  | 'setJourneyInterrupted'
> {
  return useStepProgressStore(
    useShallow((s) => ({
      completedSteps: s.completedSteps,
      startedSteps: s.startedSteps,
      failedSteps: s.failedSteps,
      stepUuidByStepKey: s.stepUuidByStepKey,
      currentStepId: s.currentStepId,
      currentStartedStepKey: s.currentStartedStepKey,
      resetProgress: s.resetProgress,
      journeyInterrupted: s.journeyInterrupted,
      setJourneyInterrupted: s.setJourneyInterrupted,
    }))
  );
}
