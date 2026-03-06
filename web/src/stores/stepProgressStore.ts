import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';

const STORAGE_KEY = 'journey-step-progress-current';

export interface StepProgressStore {
  completedSteps: string[];
  startedSteps: string[];
  stepUuidByStepKey: Record<string, string>;
  currentStepId: string | null;
  currentStartedStepKey: string | null;
  resetProgress: () => void;
  /** Internal setters used by the event listener. */
  _setCompletedSteps: (fn: (prev: string[]) => string[]) => void;
  _setStartedSteps: (fn: (prev: string[]) => string[]) => void;
  _setStepUuidByStepKey: (fn: (prev: Record<string, string>) => Record<string, string>) => void;
  _setCurrentStepId: (id: string | null) => void;
  _setCurrentStartedStepKey: (key: string | null) => void;
}

export const useStepProgressStore = create<StepProgressStore>()(
  persist(
    (set) => ({
      completedSteps: [],
      startedSteps: [],
      stepUuidByStepKey: {},
      currentStepId: null,
      currentStartedStepKey: null,

      resetProgress: () =>
        set({
          completedSteps: [],
          startedSteps: [],
          stepUuidByStepKey: {},
          currentStepId: null,
          currentStartedStepKey: null,
        }),

      _setCompletedSteps: (fn) => set((s) => ({ completedSteps: fn(s.completedSteps) })),
      _setStartedSteps: (fn) => set((s) => ({ startedSteps: fn(s.startedSteps) })),
      _setStepUuidByStepKey: (fn) => set((s) => ({ stepUuidByStepKey: fn(s.stepUuidByStepKey) })),
      _setCurrentStepId: (id) => set({ currentStepId: id }),
      _setCurrentStartedStepKey: (key) => set({ currentStartedStepKey: key }),
    }),
    { name: STORAGE_KEY }
  )
);

/** Hook that matches the previous useStepProgress API (no internal setters exposed). */
export function useStepProgress(): Pick<
  StepProgressStore,
  | 'completedSteps'
  | 'startedSteps'
  | 'stepUuidByStepKey'
  | 'currentStepId'
  | 'currentStartedStepKey'
  | 'resetProgress'
> {
  return useStepProgressStore(
    useShallow((s) => ({
      completedSteps: s.completedSteps,
      startedSteps: s.startedSteps,
      stepUuidByStepKey: s.stepUuidByStepKey,
      currentStepId: s.currentStepId,
      currentStartedStepKey: s.currentStartedStepKey,
      resetProgress: s.resetProgress,
    }))
  );
}
