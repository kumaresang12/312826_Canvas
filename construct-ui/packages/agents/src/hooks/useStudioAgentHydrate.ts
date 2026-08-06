import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getAgentStatus } from '../api/agentBuild';
import { mapAgentToStudioForm } from '../api/mapAgentToStudioForm';
import type { SimpleStep, StudioFormState } from '../types/studio';
import type { StudioBuildPhase } from './useAgentBuildFinish';

type HydrateFromStatus = (params: {
  agentId: string;
  phase: StudioBuildPhase;
  deployUrl?: string | null;
  errorMessage?: string | null;
}) => void;

type UseStudioAgentHydrateParams = {
  editAgentId: string;
  setForm: Dispatch<SetStateAction<StudioFormState>>;
  setCompletedSteps: Dispatch<SetStateAction<Set<SimpleStep>>>;
  setGuardrailsSaved: Dispatch<SetStateAction<boolean>>;
  setPublishStatus: Dispatch<SetStateAction<'idle' | 'publishing' | 'published'>>;
  setCurrentStep: Dispatch<SetStateAction<SimpleStep>>;
  setShowTestScreen: Dispatch<SetStateAction<boolean>>;
  setHydrateStatus: Dispatch<SetStateAction<'idle' | 'loading' | 'error'>>;
  setHydrateError: Dispatch<SetStateAction<string | null>>;
  prevBuildPhaseRef: MutableRefObject<string>;
  hydrateFromStatus: HydrateFromStatus;
};

/**
 * Hydrate Studio from `?agentId=` or one-shot `location.state.editAgentId`.
 * Keeps query param in the URL; clears location-state edit intent after load.
 */
export function useStudioAgentHydrate({
  editAgentId,
  setForm,
  setCompletedSteps,
  setGuardrailsSaved,
  setPublishStatus,
  setCurrentStep,
  setShowTestScreen,
  setHydrateStatus,
  setHydrateError,
  prevBuildPhaseRef,
  hydrateFromStatus,
}: UseStudioAgentHydrateParams): void {
  const location = useLocation();
  const navigate = useNavigate();
  const hydratedAgentIdRef = useRef<string | null>(null);
  const hydrateFromStatusRef = useRef(hydrateFromStatus);
  hydrateFromStatusRef.current = hydrateFromStatus;

  useEffect(() => {
    if (!editAgentId) return;
    if (hydratedAgentIdRef.current === editAgentId) {
      const leftover = { ...(location.state as Record<string, unknown> | null) };
      if (leftover && 'editAgentId' in leftover) {
        delete leftover.editAgentId;
        navigate(`${location.pathname}${location.search}`, {
          replace: true,
          state: leftover,
        });
      }
      return;
    }

    let cancelled = false;
    setHydrateStatus('loading');
    setHydrateError(null);
    setShowTestScreen(false);

    const clearLocationEditIntent = () => {
      const nextState = { ...(location.state as Record<string, unknown> | null) };
      if (!nextState || !('editAgentId' in nextState)) return;
      delete nextState.editAgentId;
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: nextState,
      });
    };

    void getAgentStatus(editAgentId)
      .then((agent) => {
        if (cancelled) return;
        const mapped = mapAgentToStudioForm(agent);
        setForm(mapped.form);
        setCompletedSteps(mapped.completedSteps);
        setGuardrailsSaved(Boolean(mapped.form.agentId));
        setPublishStatus(mapped.published ? 'published' : 'idle');
        setCurrentStep('review');
        prevBuildPhaseRef.current = mapped.buildPhase;
        hydrateFromStatusRef.current({
          agentId: mapped.form.agentId,
          phase: mapped.buildPhase,
          deployUrl: mapped.deployUrl,
          errorMessage:
            mapped.buildPhase === 'failed' ? agent.build_error || 'Build failed' : null,
        });
        hydratedAgentIdRef.current = editAgentId;
        setHydrateStatus('idle');
      })
      .catch((err) => {
        if (cancelled) return;
        setHydrateStatus('error');
        setHydrateError(err instanceof Error ? err.message : 'Failed to load agent');
      })
      .finally(() => {
        if (!cancelled) clearLocationEditIntent();
      });

    return () => {
      cancelled = true;
    };
  }, [
    editAgentId,
    location.key,
    location.pathname,
    location.search,
    navigate,
    prevBuildPhaseRef,
    setCompletedSteps,
    setCurrentStep,
    setForm,
    setGuardrailsSaved,
    setHydrateError,
    setHydrateStatus,
    setPublishStatus,
    setShowTestScreen,
  ]);
}
