import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AgentStudioShell } from '../components/studio/AgentStudioShell';
import { createAgent } from '../api/createAgent';
import { publishAgent, updateAgent } from '../api/agentBuild';
import {
  mapStudioFormToBuildPayload,
  mapStudioFormToCreatePayload,
} from '../api/mapStudioToBuild';
import { useAgentBuildFinish } from '../hooks/useAgentBuildFinish';
import { useStudioAgentHydrate } from '../hooks/useStudioAgentHydrate';
import { renderStudioOverlay } from './renderStudioOverlay';
import {
  SIMPLE_STEPS,
  INITIAL_STUDIO_FORM_STATE,
  canNavigateToStep,
  canSaveStudioDraft,
  validateIdentityStep,
  validateInstructionsStep,
  validateKnowledgeStep,
  validateModelStep,
  validateReviewStep,
  type SimpleStep,
  type StudioFormState,
} from '../types/studio';

type StudioLocationState = {
  editAgentId?: string;
};

/**
 * Agent Studio page — Agent Configuration shell + per-step panels.
 * Framework @riai/canvas-ui components + semantic tokens; no local CSS modules.
 */
export const AgentStudioPage: React.FC = () => {
  const location = useLocation();
  const locationState = (location.state as StudioLocationState | null) ?? null;
  /** Prefer `?agentId=` (visible in URL); fall back to one-shot location state. */
  const editAgentId = (
    new URLSearchParams(location.search).get('agentId') ||
    locationState?.editAgentId ||
    ''
  ).trim();

  const [currentStep, setCurrentStep] = useState<SimpleStep>('identity');
  const [completedSteps, setCompletedSteps] = useState<Set<SimpleStep>>(() => new Set());
  const [form, setForm] = useState<StudioFormState>(INITIAL_STUDIO_FORM_STATE);
  const [guardrailsSaved, setGuardrailsSaved] = useState(false);
  const [isSavingAgent, setIsSavingAgent] = useState(false);
  const [saveAgentError, setSaveAgentError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [headerActionError, setHeaderActionError] = useState<string | null>(null);
  const [publishStatus, setPublishStatus] = useState<'idle' | 'publishing' | 'published'>('idle');
  const [showTestScreen, setShowTestScreen] = useState(false);
  const [hydrateStatus, setHydrateStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [hydrateError, setHydrateError] = useState<string | null>(null);
  const prevBuildPhaseRef = useRef<string>('idle');

  const onAgentId = useCallback((agentId: string) => {
    setForm((prev) => ({ ...prev, agentId }));
  }, []);

  const buildFinish = useAgentBuildFinish({ form, onAgentId });

  useStudioAgentHydrate({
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
    hydrateFromStatus: buildFinish.hydrateFromStatus,
  });

  /** Open Test only after a live build/warmup finishes — not when hydrating an existing agent. */
  useEffect(() => {
    const prev = prevBuildPhaseRef.current;
    prevBuildPhaseRef.current = buildFinish.phase;
    if (
      buildFinish.phase === 'ready' &&
      (prev === 'warming' || prev === 'building')
    ) {
      setShowTestScreen(true);
    }
  }, [buildFinish.phase]);

  const stepOrder = SIMPLE_STEPS;
  const agentTitle = form.agentName.trim() || 'Untitled agent';
  const isGuardrailsStep = currentStep === 'guardrails';
  const isKnowledgeStep = currentStep === 'knowledge';
  const isReviewStep = currentStep === 'review';
  const agentId = (buildFinish.activeAgentId || form.agentId).trim();

  const identityComplete = validateIdentityStep(form);

  const effectiveCompletedSteps = useMemo(() => {
    const next = new Set(completedSteps);
    if (identityComplete) next.add('identity');
    else next.delete('identity');
    return next;
  }, [completedSteps, identityComplete]);

  const profilePercent = (effectiveCompletedSteps.size / stepOrder.length) * 100;

  const canNavigateTo = useCallback(
    (step: SimpleStep) => canNavigateToStep(step, currentStep, effectiveCompletedSteps, stepOrder),
    [currentStep, effectiveCompletedSteps, stepOrder],
  );

  const canContinue = useMemo(() => {
    if (currentStep === 'identity') return validateIdentityStep(form);
    if (currentStep === 'instructions') return validateInstructionsStep(form);
    if (currentStep === 'model') return validateModelStep(form);
    if (currentStep === 'guardrails') return guardrailsSaved;
    if (currentStep === 'knowledge') return validateKnowledgeStep(form);
    if (currentStep === 'review') return validateReviewStep(form) && !buildFinish.isBusy;
    return true;
  }, [buildFinish.isBusy, currentStep, form, guardrailsSaved]);

  /** Footer Save draft — identity ready; disabled on Guardrails. */
  const canSaveDraft = isGuardrailsStep ? false : canSaveStudioDraft(form);
  const canSaveAgent =
    isGuardrailsStep &&
    !guardrailsSaved &&
    !isSavingAgent &&
    validateIdentityStep(form) &&
    validateInstructionsStep(form) &&
    validateModelStep(form);

  // Web header gates
  const canTest = buildFinish.phase === 'ready' && Boolean(agentId);
  const canHeaderSave =
    saveStatus !== 'saving' && Boolean(form.agentName.trim());
  /** Unlocked once build leaves idle or agent exists (web headerActionsDisabled inverse). */
  const canPublishHeader =
    publishStatus !== 'publishing' &&
    (Boolean(agentId) || buildFinish.phase !== 'idle');
  /** Actual publish API only when warmed up. */
  const canPublishApi = buildFinish.phase === 'ready' && publishStatus === 'idle' && Boolean(agentId);

  const headerSaveLabel =
    saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : 'Save';

  const markCompleteAndGo = (next: SimpleStep) => {
    setCompletedSteps((prev) => {
      const nextSet = new Set(prev);
      nextSet.add(currentStep);
      return nextSet;
    });
    setCurrentStep(next);
  };

  const handleContinue = () => {
    if (!canContinue) return;
    const idx = stepOrder.indexOf(currentStep);
    if (idx < 0) return;
    if (idx >= stepOrder.length - 1) {
      if (!validateReviewStep(form)) return;
      setCompletedSteps((prev) => new Set(prev).add(currentStep));
      buildFinish.startFinish();
      return;
    }
    markCompleteAndGo(stepOrder[idx + 1]);
  };

  const handleSkip = () => {
    if (!isKnowledgeStep) return;
    const idx = stepOrder.indexOf(currentStep);
    if (idx < 0 || idx >= stepOrder.length - 1) return;
    markCompleteAndGo(stepOrder[idx + 1]);
  };

  const handlePrevious = () => {
    const idx = stepOrder.indexOf(currentStep);
    if (idx <= 0) return;
    setCurrentStep(stepOrder[idx - 1]);
  };

  const persistAgent = useCallback(async (): Promise<boolean> => {
    const id = (buildFinish.activeAgentId || form.agentId).trim();
    if (!id || saveStatus === 'saving') return false;
    setSaveStatus('saving');
    setHeaderActionError(null);
    try {
      const { updatePayload } = mapStudioFormToBuildPayload(form, null);
      await updateAgent(id, updatePayload);
      setSaveStatus('saved');
      window.setTimeout(() => setSaveStatus('idle'), 2500);
      return true;
    } catch (err) {
      setSaveStatus('idle');
      setHeaderActionError(err instanceof Error ? err.message : 'Save failed.');
      return false;
    }
  }, [buildFinish.activeAgentId, form, saveStatus]);

  const handleHeaderSave = () => {
    if (!canHeaderSave) return;
    void persistAgent();
  };

  const handleSaveDraft = () => {
    if (!canSaveDraft) return;
    void persistAgent();
  };

  const handleTest = () => {
    if (!canTest) return;
    setShowTestScreen(true);
  };

  const handlePublish = async () => {
    if (!canPublishHeader) return;
    setHeaderActionError(null);
    if (!canPublishApi) {
      setHeaderActionError(
        'Finish Save & Finish (build + warmup) before publishing.',
      );
      return;
    }
    const id = agentId;
    setPublishStatus('publishing');
    try {
      await publishAgent(id);
      setPublishStatus('published');
      setShowTestScreen(true);
    } catch (err) {
      setPublishStatus('idle');
      setHeaderActionError(err instanceof Error ? err.message : 'Publish failed.');
    }
  };

  const handleSaveAgent = async () => {
    if (!canSaveAgent) return;
    setIsSavingAgent(true);
    setSaveAgentError(null);
    try {
      // POST /v1/agents — same filled metadata as /build (create parity).
      const created = await createAgent(mapStudioFormToCreatePayload(form));
      const id = created.agent_id?.trim();
      if (!id) {
        throw new Error('POST /v1/agents did not return an agent id.');
      }
      setForm((prev) => ({
        ...prev,
        agentId: id,
      }));
      setGuardrailsSaved(true);
      setCompletedSteps((prev) => new Set(prev).add('guardrails'));
    } catch (err) {
      setSaveAgentError(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setIsSavingAgent(false);
    }
  };

  const showReadyOverlay =
    showTestScreen && buildFinish.phase === 'ready' && Boolean(agentId);
  const finishOverlay =
    buildFinish.showProgress ||
    showReadyOverlay ||
    hydrateStatus === 'loading' ||
    isSavingAgent;

  const overlayOrStep = renderStudioOverlay({
    hydrateStatus,
    hydrateError,
    showReadyOverlay,
    showProgress: buildFinish.showProgress,
    isSavingAgent,
    form,
    agentId,
    deployUrl: buildFinish.deployUrl,
    published: publishStatus === 'published',
    buildPhase: buildFinish.phase,
    buildMessage: buildFinish.message,
    buildError: buildFinish.error,
    timedOut: buildFinish.timedOut,
    currentStep,
    isGuardrailsStep,
    isReviewStep,
    saveAgentError,
    reviewIdleError:
      isReviewStep && buildFinish.phase === 'idle' ? buildFinish.error : null,
    onBackFromTest: () => {
      setShowTestScreen(false);
      setCurrentStep('review');
    },
    onRetry: () => buildFinish.retry(),
    onCheckStatus: () => void buildFinish.checkStatus(),
    onDismissProgress: () => {
      buildFinish.dismiss();
      setShowTestScreen(false);
      setCurrentStep('review');
    },
    onStateChange: setForm,
    onEditStep: setCurrentStep,
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <AgentStudioShell
        agentTitle={agentTitle}
        currentStep={currentStep}
        completedSteps={effectiveCompletedSteps}
        stepOrder={stepOrder}
        onStepClick={setCurrentStep}
        canNavigateTo={canNavigateTo}
        profilePercent={profilePercent}
        canContinue={canContinue}
        canSaveDraft={canSaveDraft}
        canTest={canTest}
        canHeaderSave={canHeaderSave}
        headerSaveLabel={headerSaveLabel}
        canPublish={canPublishHeader}
        onTest={handleTest}
        onHeaderSave={handleHeaderSave}
        onPublish={() => void handlePublish()}
        showSaveAgent={isGuardrailsStep}
        canSaveAgent={canSaveAgent}
        isSavingAgent={isSavingAgent}
        onSaveAgent={() => void handleSaveAgent()}
        showSkip={isKnowledgeStep}
        onSkip={handleSkip}
        onPrevious={handlePrevious}
        onSaveDraft={handleSaveDraft}
        onContinue={handleContinue}
        finishOverlay={finishOverlay}
      >
        {overlayOrStep}
        {headerActionError ? (
          <p
            role="alert"
            style={{
              margin: finishOverlay ? '0.75rem auto' : '0 auto 1rem',
              maxWidth: 720,
              width: '100%',
              padding: finishOverlay ? '0 1.5rem' : undefined,
              boxSizing: 'border-box',
              fontSize: 13,
              color: 'var(--color-fg-error-primary, #d92d20)',
            }}
          >
            {headerActionError}
          </p>
        ) : null}
      </AgentStudioShell>
    </div>
  );
};

export default AgentStudioPage;
