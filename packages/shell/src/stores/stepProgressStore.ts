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
  /**
   * Maps step ID (step.id used in the flow document) → execution status
   * ("completed" | "active" | "failed"). Updated by the flow view via
   * setLiveStatusByStepId so config panels can check lock state.
   */
  liveStatusByStepId: Record<string, string>;
  /** True when journey execution has been interrupted (e.g. user paused / HITL). */
  journeyInterrupted: boolean;
  setJourneyInterrupted: (interrupted: boolean) => void;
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
  setLiveStatusByStepId: (map: Record<string, string>) => void;
}

export const useStepProgressStore = create<StepProgressStore>()((set) => ({
  currentSessionId: null,
  completedSteps: [],
  startedSteps: [],
  failedSteps: [],
  stepUuidByStepKey: {},
  currentStepId: null,
  currentStartedStepKey: null,
  liveStatusByStepId: {},
  journeyInterrupted: false,

  setJourneyInterrupted: (interrupted) => set({ journeyInterrupted: Boolean(interrupted) }),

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
      liveStatusByStepId: {},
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
  setLiveStatusByStepId: (map) => set({ liveStatusByStepId: map }),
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

/**
 * Returns true when a step is locked for editing — i.e. it has been completed
 * or is currently in-progress (executing).
 *
 * Matching strategy (in order):
 * 1. Check `liveStatusByStepId` (the authoritative map computed by the flow view).
 * 2. Check `currentStepId` against the step's UUID/id.
 * 3. Reverse-lookup UUID through `stepUuidByStepKey`.
 * 4. Direct `step-${stepIndex}` check in completedSteps/startedSteps.
 */
export function useIsStepLocked(
  stepIdentifier: { stepUuid?: string; id?: string; stepIndex?: number; status?: string } | null | undefined,
): boolean {
  return useStepProgressStore(
    useShallow((s) => {
      if (!stepIdentifier) return false;

      const { stepUuid, id, stepIndex } = stepIdentifier;

      // Strategy 1: liveStatusByStepId (authoritative — computed by the flow view)
      if (id && s.liveStatusByStepId[id]) {
        const liveStatus = s.liveStatusByStepId[id];
        if (liveStatus === 'completed' || liveStatus === 'active') {
          return true;
        }
      }

      const targetUuid = stepUuid || id;

      // Strategy 2: currently executing step
      if (targetUuid && s.currentStepId && s.currentStepId === targetUuid) {
        return true;
      }

      // Strategy 3: reverse-lookup by UUID through stepUuidByStepKey
      if (targetUuid) {
        for (const [key, uuid] of Object.entries(s.stepUuidByStepKey)) {
          if (uuid === targetUuid) {
            if (s.completedSteps.includes(key) || s.startedSteps.includes(key)) {
              return true;
            }
          }
        }
      }

      // Strategy 4: direct stepIndex check
      if (typeof stepIndex === 'number') {
        const key = `step-${stepIndex}`;
        if (s.completedSteps.includes(key) || s.startedSteps.includes(key)) {
          return true;
        }
      }

      return false;
    })
  );
}
