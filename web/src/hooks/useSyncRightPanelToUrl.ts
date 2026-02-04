import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useRightPanel } from '../contexts/RightPanelContext';

const PANEL_PARAM = 'panel';
const STEP_ID_PARAM = 'stepId';
const PHASE_ID_PARAM = 'phaseId';

type PanelParam = 'chat' | 'step';

/**
 * Syncs Right Panel state with URL search params for shareable/bookmarkable links.
 *
 * URL -> context: on load and when search params change, opens step panel when
 * panel=step&stepId=... (and optional phaseId=...) or shows chat otherwise.
 *
 * Context -> URL: when panel content changes (e.g. openStepConfig / showChat),
 * updates search params so the URL reflects current panel. Preserves other
 * params (e.g. sessionId, journeyId).
 *
 * Must be used inside both Router and RightPanelProvider.
 */
export function useSyncRightPanelToUrl(): void {
  const [searchParams, setSearchParams] = useSearchParams();
  const { contentType, contentProps, openStepConfig, showChat } = useRightPanel();
  const isSyncingFromUrl = useRef(false);

  // URL -> context: drive panel from URL when panel-related params change
  const panelParam = searchParams.get(PANEL_PARAM);
  const stepIdParam = searchParams.get(STEP_ID_PARAM);
  const phaseIdParam = searchParams.get(PHASE_ID_PARAM);

  useEffect(() => {
    const panel = panelParam as PanelParam | null;
    // When URL has no panel param, leave context unchanged (don't override UI-driven openStepConfig)
    if (panel === null || panel === undefined) {
      return;
    }
    isSyncingFromUrl.current = true;
    if (panel === 'step') {
      openStepConfig({
        stepId: stepIdParam || undefined,
        phaseId: phaseIdParam || undefined,
      });
    } else {
      showChat();
    }
    // Defer reset so the guard is still true when the context->URL effect runs
    // (React batches state updates; sibling effects run in the same pass).
    const reset = () => {
      isSyncingFromUrl.current = false;
    };
    queueMicrotask(reset);
  }, [panelParam, stepIdParam, phaseIdParam, openStepConfig, showChat]);

  // Context -> URL: keep URL in sync when panel content changes (e.g. from UI)
  useEffect(() => {
    if (isSyncingFromUrl.current) return;

    const next = new URLSearchParams(searchParams);

    if (contentType === 'step') {
      next.set(PANEL_PARAM, 'step');
      if (contentProps?.stepId) {
        next.set(STEP_ID_PARAM, contentProps.stepId);
      } else {
        next.delete(STEP_ID_PARAM);
      }
      if (contentProps?.phaseId) {
        next.set(PHASE_ID_PARAM, contentProps.phaseId);
      } else {
        next.delete(PHASE_ID_PARAM);
      }
    } else {
      next.delete(PANEL_PARAM);
      next.delete(STEP_ID_PARAM);
      next.delete(PHASE_ID_PARAM);
    }

    const nextStr = next.toString();
    const currentStr = searchParams.toString();
    if (nextStr !== currentStr) {
      setSearchParams(next, { replace: true });
    }
  }, [contentType, contentProps, searchParams, setSearchParams]);
}
