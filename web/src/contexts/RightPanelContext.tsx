import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

/**
 * Right Panel Content Types
 * Defines what can be rendered in the right panel
 * Add new panel types here as needed
 */
export type RightPanelContentType = 'chat' | 'step' | null;

/**
 * Story-aligned panel mode for logging/analytics.
 * Derived from contentType and contentProps (stepId presence = edit).
 */
export type PanelMode = 'CHAT' | 'ADD_STEP' | 'EDIT_STEP' | 'HIDDEN';

export interface RightPanelContentProps {
  stepId?: string | null;
  phaseId?: string | null;
  /** Full step data when opening step config from strategy flow (enables showing all details). */
  step?: StrategyFlowStep | null;
  journeyId?: string | null;
  onClose?: () => void;
}

const PANEL_PARAM = 'panel';
const STEP_ID_PARAM = 'stepId';
const PHASE_ID_PARAM = 'phaseId';

/**
 * Serializes right panel state to URL search params for share/deep-links.
 * Use from a "Share" action to build a canonical URL; no automatic URL syncing.
 *
 * @param contentType - current panel content type
 * @param contentProps - optional step/phase props
 * @returns query string (e.g. "panel=step&stepId=step-1&phaseId=phase-1") or ""
 */
export function serializePanelStateToQuery(
  contentType: RightPanelContentType,
  contentProps?: RightPanelContentProps
): string {
  // Serialize step config state if contentProps exists (step config is now in accordion)
  if (!contentProps) {
    return '';
  }
  const params = new URLSearchParams();
  params.set(PANEL_PARAM, 'step');
  if (contentProps.stepId) {
    params.set(STEP_ID_PARAM, contentProps.stepId);
  }
  if (contentProps.phaseId) {
    params.set(PHASE_ID_PARAM, contentProps.phaseId);
  }
  return params.toString();
}

interface RightPanelContextValue {
  /**
   * Current content type being displayed in the right panel
   */
  contentType: RightPanelContentType;
  /**
   * Optional props associated with the current content type
   */
  contentProps?: RightPanelContentProps;
  /**
   * Derived panel mode for logging/analytics: CHAT | ADD_STEP | EDIT_STEP
   */
  panelMode: PanelMode;
  /**
   * Active phase id when in step panel (derived from contentProps.phaseId)
   */
  activePhaseId: string | undefined;
  /**
   * Active step id when in step panel (derived from contentProps.stepId)
   */
  activeStepId: string | undefined;
  /**
   * Set the content type to display in the right panel
   */
  setContentType: (type: RightPanelContentType) => void;
  /**
   * Set content-specific props
   */
  setContentProps: (props?: RightPanelContentProps) => void;
  /**
   * Show chat panel (default)
   */
  showChat: () => void;
  /**
   * Hide the right panel (set to null)
   */
  hidePanel: () => void;
  /**
   * Convenience: open step config with optional ids
   */
  openStepConfig: (opts?: RightPanelContentProps) => void;
  /**
   * Serialize current panel state to URL query string for Share/deep-linking.
   * Does not update the browser URL; call explicitly from a Share action.
   */
  serializePanelState: () => string;
}

const RightPanelContext = createContext<RightPanelContextValue | undefined>(undefined);

/**
 * Right Panel Context Provider
 *
 * Provides a single source of truth for managing right panel content.
 * The right panel acts as a container/slot that can display different content
 * based on the contentType state.
 */
export const RightPanelProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [contentType, setContentType] = useState<RightPanelContentType>('chat');
  const [contentProps, setContentProps] = useState<RightPanelContentProps | undefined>(undefined);

  const showChat = useCallback(() => {
    setContentType('chat');
    setContentProps(undefined);
  }, []);

  const hidePanel = useCallback(() => {
    setContentType(null);
    setContentProps(undefined);
  }, []);

  const openStepConfig = useCallback((opts?: RightPanelContentProps) => {
    setContentProps(opts);
    // Keep contentType as 'chat' - step config is now shown in accordion at bottom
    // This ensures RightPanel always shows Chat
  }, []);

  const panelMode: PanelMode =
    contentType === null
      ? 'HIDDEN'
      : contentType === 'chat'
        ? 'CHAT'
        : contentProps?.stepId
          ? 'EDIT_STEP'
          : 'ADD_STEP';
  // Derive active IDs from contentProps (step config is now in accordion, not right panel)
  const activePhaseId = contentProps?.phaseId ?? undefined;
  const activeStepId = contentProps?.stepId ?? undefined;

  const serializePanelState = useCallback(
    () => serializePanelStateToQuery(contentType, contentProps),
    [contentType, contentProps]
  );

  const value: RightPanelContextValue = {
    contentType,
    contentProps,
    panelMode,
    activePhaseId,
    activeStepId,
    setContentType,
    setContentProps,
    showChat,
    hidePanel,
    openStepConfig,
    serializePanelState,
  };

  return <RightPanelContext.Provider value={value}>{children}</RightPanelContext.Provider>;
};

/**
 * Hook to access right panel context
 *
 * @throws Error if used outside RightPanelProvider
 */
export const useRightPanel = (): RightPanelContextValue => {
  const context = useContext(RightPanelContext);
  if (context === undefined) {
    throw new Error('useRightPanel must be used within a RightPanelProvider');
  }
  return context;
};
