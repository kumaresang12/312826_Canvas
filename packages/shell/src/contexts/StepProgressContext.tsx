import type { ReactNode } from 'react';
import React from 'react';

import { StepProgressEffects } from '../components/StepProgressEffects';
import { useStepProgress as useStepProgressFromStore } from '../stores/stepProgressStore';

export type { StepProgressStore } from '../stores/stepProgressStore';

/**
 * Hook to access step progress state (Zustand store with localStorage persist).
 * @deprecated Import from '../stores' instead.
 */
export const useStepProgress = useStepProgressFromStore;

/**
 * Registers llm-system-event listener and updates the store. Renders children.
 * Prefer wrapping app with <StepProgressEffects> from '../components/StepProgressEffects'.
 */
export const StepProgressProvider: React.FC<{ children: ReactNode }> = ({ children }) => (
  <StepProgressEffects>{children}</StepProgressEffects>
);
