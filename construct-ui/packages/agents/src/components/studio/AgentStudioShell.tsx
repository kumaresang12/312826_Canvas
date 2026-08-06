import React from 'react';
import { HeroBackground } from '@riai/canvas-ui';
import type { SimpleStep } from '../../types/studio';
import { AgentStudioFooter, AgentStudioHeader } from './AgentStudioChrome';
import { StudioSidebar } from './StudioSidebar';

export type AgentStudioShellProps = {
  agentTitle: string;
  currentStep: SimpleStep;
  completedSteps: Set<SimpleStep>;
  stepOrder: SimpleStep[];
  onStepClick: (step: SimpleStep) => void;
  canNavigateTo: (step: SimpleStep) => boolean;
  profilePercent: number;
  canContinue: boolean;
  /** Footer Save draft — identity mandatories (disabled on Guardrails). */
  canSaveDraft: boolean;
  /** Header Test — build+warmup ready (web canTest). */
  canTest: boolean;
  /** Header Save — name set and not mid-save (web header Save). */
  canHeaderSave: boolean;
  headerSaveLabel?: string;
  /** Header Publish — unlocked after build starts or agent exists (web headerActionsDisabled). */
  canPublish: boolean;
  onTest: () => void;
  onHeaderSave: () => void;
  onPublish: () => void;
  /** Guardrails step: Save between Save draft and Continue (POST /v1/agents). */
  showSaveAgent?: boolean;
  canSaveAgent?: boolean;
  isSavingAgent?: boolean;
  onSaveAgent?: () => void;
  /** Knowledge step: Skip between Save draft and Continue. */
  showSkip?: boolean;
  onSkip?: () => void;
  onPrevious: () => void;
  onSaveDraft: () => void;
  onContinue: () => void;
  /** After Save & Finish: keep header, hide sidebar + footer (progress / ready). */
  finishOverlay?: boolean;
  children: React.ReactNode;
};

/**
 * Two-column Agent Studio chrome (no chat).
 * Layout + tokens inline — same style as AppSidebar / AGENT_STUDIO_APPROACH.
 */
export const AgentStudioShell: React.FC<AgentStudioShellProps> = ({
  agentTitle,
  currentStep,
  completedSteps,
  stepOrder,
  onStepClick,
  canNavigateTo,
  profilePercent,
  canContinue,
  canSaveDraft,
  canTest,
  canHeaderSave,
  headerSaveLabel = 'Save',
  canPublish,
  onTest,
  onHeaderSave,
  onPublish,
  showSaveAgent = false,
  canSaveAgent = false,
  isSavingAgent = false,
  onSaveAgent,
  showSkip = false,
  onSkip,
  onPrevious,
  onSaveDraft,
  onContinue,
  finishOverlay = false,
  children,
}) => {
  const isFirst = currentStep === stepOrder[0];

  return (
    <div
      data-testid="agent-studio-shell"
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      <AgentStudioHeader
        agentTitle={agentTitle}
        canTest={canTest}
        canHeaderSave={canHeaderSave}
        headerSaveLabel={headerSaveLabel}
        canPublish={canPublish}
        onTest={onTest}
        onHeaderSave={onHeaderSave}
        onPublish={onPublish}
      />

      <div
        data-testid="agent-studio-body"
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          alignItems: 'stretch',
        }}
      >
        {!finishOverlay ? (
          <StudioSidebar
            currentStep={currentStep}
            completedSteps={completedSteps}
            stepOrder={stepOrder}
            onStepClick={onStepClick}
            canNavigateTo={canNavigateTo}
            profilePercent={profilePercent}
          />
        ) : null}

        <div
          style={{
            flex: '1 1 auto',
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            position: 'relative',
            background: 'var(--color-bg-primary, #ffffff)',
          }}
        >
          {!finishOverlay ? (
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: 0,
                overflow: 'hidden',
                pointerEvents: 'none',
                zIndex: 0,
              }}
            >
              <HeroBackground />
            </div>
          ) : null}

          <div
            style={{
              flex: '1 1 auto',
              minHeight: 0,
              overflowY: 'auto',
              overflowX: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              alignItems: finishOverlay ? 'stretch' : 'center',
              padding: finishOverlay ? 0 : '2rem 1.5rem 2rem',
              position: 'relative',
              zIndex: 1,
            }}
          >
            {children}
          </div>

          {!finishOverlay ? (
            <AgentStudioFooter
              isFirst={isFirst}
              canContinue={canContinue}
              canSaveDraft={canSaveDraft}
              showSaveAgent={showSaveAgent}
              canSaveAgent={canSaveAgent}
              isSavingAgent={isSavingAgent}
              showSkip={showSkip}
              continueLabel={currentStep === 'review' ? 'Save & Finish' : 'Continue'}
              onPrevious={onPrevious}
              onSaveDraft={onSaveDraft}
              onSaveAgent={onSaveAgent}
              onSkip={onSkip}
              onContinue={onContinue}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
