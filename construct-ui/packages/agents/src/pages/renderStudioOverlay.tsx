import React from 'react';
import { TryAgentScreen } from '../components/studio/TryAgentScreen';
import { SimpleBuildProgress } from '../components/studio/SimpleBuildProgress';
import { SavingAgentProgress } from '../components/studio/SavingAgentProgress';
import { renderStudioStep } from './renderStudioStep';
import type { SimpleStep, StudioFormState } from '../types/studio';
import type { StudioBuildPhase } from '../hooks/useAgentBuildFinish';

export type StudioOverlayParams = {
  hydrateStatus: 'idle' | 'loading' | 'error';
  hydrateError: string | null;
  showReadyOverlay: boolean;
  showProgress: boolean;
  /** Guardrails Save — full-area loader while POST /v1/agents runs. */
  isSavingAgent: boolean;
  form: StudioFormState;
  agentId: string;
  deployUrl: string | null | undefined;
  published: boolean;
  buildPhase: StudioBuildPhase;
  buildMessage: string | null | undefined;
  buildError: string | null | undefined;
  timedOut: boolean;
  currentStep: SimpleStep;
  isGuardrailsStep: boolean;
  isReviewStep: boolean;
  saveAgentError: string | null;
  reviewIdleError: string | null;
  onBackFromTest: () => void;
  onRetry: () => void;
  onCheckStatus: () => void;
  onDismissProgress: () => void;
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>;
  onEditStep: (step: SimpleStep) => void;
};

/** Main studio body: hydrate / try / progress / step (presentation only). */
export function renderStudioOverlay(params: StudioOverlayParams): React.ReactNode {
  const {
    hydrateStatus,
    hydrateError,
    showReadyOverlay,
    showProgress,
    isSavingAgent,
    form,
    agentId,
    deployUrl,
    published,
    buildPhase,
    buildMessage,
    buildError,
    timedOut,
    currentStep,
    isGuardrailsStep,
    isReviewStep,
    saveAgentError,
    reviewIdleError,
    onBackFromTest,
    onRetry,
    onCheckStatus,
    onDismissProgress,
    onStateChange,
    onEditStep,
  } = params;

  if (hydrateStatus === 'loading') {
    return (
      <div
        data-testid="studio-hydrate-loading"
        style={{
          flex: 1,
          display: 'grid',
          placeItems: 'center',
          color: 'var(--color-text-secondary, #64748b)',
          fontSize: 14,
        }}
      >
        Loading agent…
      </div>
    );
  }

  if (hydrateStatus === 'error') {
    return (
      <div
        data-testid="studio-hydrate-error"
        role="alert"
        style={{
          flex: 1,
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          color: 'var(--color-fg-error-primary, #d92d20)',
          fontSize: 14,
          textAlign: 'center',
        }}
      >
        {hydrateError || 'Failed to load agent'}
      </div>
    );
  }

  if (showReadyOverlay) {
    return (
      <TryAgentScreen
        agentName={form.agentName}
        agentId={agentId}
        deployUrl={deployUrl}
        published={published}
        onBack={onBackFromTest}
      />
    );
  }

  if (showProgress) {
    return (
      <SimpleBuildProgress
        agentName={form.agentName}
        message={buildMessage ?? buildError}
        status={
          buildPhase === 'warming' ? 'warming' : buildPhase === 'failed' ? 'failed' : 'building'
        }
        timedOut={timedOut}
        onRetry={onRetry}
        onCheckStatus={onCheckStatus}
        onDismiss={onDismissProgress}
      />
    );
  }

  if (isSavingAgent) {
    return <SavingAgentProgress agentName={form.agentName} />;
  }

  return (
    <>
      {renderStudioStep(currentStep, form, onStateChange, onEditStep)}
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
      {isReviewStep && reviewIdleError ? (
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
          {reviewIdleError}
        </p>
      ) : null}
    </>
  );
}
