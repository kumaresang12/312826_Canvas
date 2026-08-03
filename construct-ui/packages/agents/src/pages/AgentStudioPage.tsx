import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AgentStudioShell } from '../components/studio/AgentStudioShell';
import { AgentReadyPanel } from '../components/studio/AgentReadyPanel';
import { SimpleBuildProgress } from '../components/studio/SimpleBuildProgress';
import { IdentityStep } from '../components/studio/steps/IdentityStep';
import { InstructionsStep } from '../components/studio/steps/InstructionsStep';
import { ModelStep } from '../components/studio/steps/ModelStep';
import { ConnectorsStep } from '../components/studio/steps/ConnectorsStep';
import { KnowledgeStep } from '../components/studio/steps/KnowledgeStep';
import { ToolsStep } from '../components/studio/steps/ToolsStep';
import { SkillsStep } from '../components/studio/steps/SkillsStep';
import { GuardrailsStep } from '../components/studio/steps/GuardrailsStep';
import { AgentSettingsStep } from '../components/studio/steps/AgentSettingsStep';
import { ReviewStep } from '../components/studio/steps/ReviewStep';
import { createAgent } from '../api/createAgent';
import { publishAgent, updateAgent } from '../api/agentBuild';
import { mapStudioFormToBuildPayload } from '../api/mapStudioToBuild';
import { useAgentBuildFinish } from '../hooks/useAgentBuildFinish';
import {
  SIMPLE_STEPS,
  INITIAL_STUDIO_FORM_STATE,
  canNavigateToStep,
  canSaveStudioDraft,
  isCustomAgentIcon,
  validateIdentityStep,
  validateInstructionsStep,
  validateKnowledgeStep,
  validateModelStep,
  validateReviewStep,
  type SimpleStep,
  type StudioFormState,
} from '../types/studio';

function renderStep(
  step: SimpleStep,
  form: StudioFormState,
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>,
  onEditStep: (step: SimpleStep) => void,
) {
  switch (step) {
    case 'identity':
      return <IdentityStep state={form} onStateChange={onStateChange} />;
    case 'instructions':
      return <InstructionsStep state={form} onStateChange={onStateChange} />;
    case 'model':
      return <ModelStep state={form} onStateChange={onStateChange} />;
    case 'connectors':
      return <ConnectorsStep />;
    case 'guardrails':
      return <GuardrailsStep />;
    case 'knowledge':
      return <KnowledgeStep state={form} onStateChange={onStateChange} />;
    case 'tools':
      return <ToolsStep />;
    case 'skills':
      return <SkillsStep />;
    case 'agentSettings':
      return <AgentSettingsStep state={form} onStateChange={onStateChange} />;
    case 'review':
      return <ReviewStep state={form} onStateChange={onStateChange} onEdit={onEditStep} />;
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }
}

function studioIconForApi(form: StudioFormState): string {
  if (isCustomAgentIcon(form.agentIcon)) return 'custom';
  return String(form.agentIcon || 'bot');
}

/**
 * Agent Studio page — Agent Configuration shell + per-step panels.
 * Framework @riai/canvas-ui components + semantic tokens; no local CSS modules.
 */
export const AgentStudioPage: React.FC = () => {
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

  const onAgentId = useCallback((agentId: string) => {
    setForm((prev) => ({ ...prev, agentId }));
  }, []);

  const buildFinish = useAgentBuildFinish({ form, onAgentId });

  /** After Save & Finish warmup, open Test screen (web parity). Keep phase ready. */
  useEffect(() => {
    if (buildFinish.phase === 'ready') {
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
      const created = await createAgent({
        name: form.agentName.trim(),
        desc:
          form.agentDescription.trim() ||
          form.businessGoal.trim() ||
          form.agentName.trim(),
        icon: studioIconForApi(form),
        instruction: form.systemPrompt.trim(),
        instruction_template: form.responseStyle || 'custom',
        protocol: 'bedrock',
        model: form.intelligenceModel.trim(),
        kf_count: 0,
      });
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
  const finishOverlay = buildFinish.showProgress || showReadyOverlay;

  let overlayOrStep: React.ReactNode;
  if (showReadyOverlay) {
    overlayOrStep = (
      <AgentReadyPanel
        agentName={form.agentName}
        agentId={agentId}
        deployUrl={buildFinish.deployUrl}
        published={publishStatus === 'published'}
        onBack={() => {
          setShowTestScreen(false);
          setCurrentStep('review');
        }}
      />
    );
  } else if (buildFinish.showProgress) {
    overlayOrStep = (
      <SimpleBuildProgress
        agentName={form.agentName}
        message={buildFinish.message ?? buildFinish.error}
        status={
          buildFinish.phase === 'warming'
            ? 'warming'
            : buildFinish.phase === 'failed'
              ? 'failed'
              : 'building'
        }
        timedOut={buildFinish.timedOut}
        onRetry={() => buildFinish.retry()}
        onCheckStatus={() => void buildFinish.checkStatus()}
        onDismiss={() => {
          buildFinish.dismiss();
          setShowTestScreen(false);
          setCurrentStep('review');
        }}
      />
    );
  } else {
    overlayOrStep = (
      <>
        {renderStep(currentStep, form, setForm, setCurrentStep)}
        {isGuardrailsStep && saveAgentError ? (
          <p
            role="alert"
            style={{
              margin: '0 auto 1rem',
              maxWidth: 720,
              width: '100%',
              fontSize: 13,
              color: 'var(--color-fg-error-primary, #d92d20)',
            }}
          >
            {saveAgentError}
          </p>
        ) : null}
        {isReviewStep && buildFinish.error && buildFinish.phase === 'idle' ? (
          <p
            role="alert"
            style={{
              margin: '0 auto 1rem',
              maxWidth: 720,
              width: '100%',
              fontSize: 13,
              color: 'var(--color-fg-error-primary, #d92d20)',
            }}
          >
            {buildFinish.error}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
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
