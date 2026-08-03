import React from 'react';
import { Button, HeroBackground } from '@riai/canvas-ui';
import type { SimpleStep } from '../../types/studio';
import { GeneralModeBadge } from './ModeToggle';
import { StudioSidebar } from './StudioSidebar';
import { PlayIcon, SaveIcon, RocketIcon } from './StudioIcons';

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
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      <header
        data-testid="agent-studio-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '8px 20px',
          minHeight: 48,
          borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
          background: 'var(--color-bg-primary, #ffffff)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
          <span
            data-testid="studio-header-agent-title"
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: 'var(--color-text-secondary, #6b7280)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 'min(100%, 20rem)',
            }}
          >
            {agentTitle}
          </span>
          <GeneralModeBadge />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leadingIcon={PlayIcon}
            data-testid="studio-header-test"
            isDisabled={!canTest}
            onPress={onTest}
          >
            Test
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leadingIcon={SaveIcon}
            data-testid="studio-header-save"
            isDisabled={!canHeaderSave}
            onPress={onHeaderSave}
          >
            {headerSaveLabel}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            leadingIcon={RocketIcon}
            data-testid="studio-header-publish"
            isDisabled={!canPublish}
            onPress={onPublish}
            style={{
              background: 'var(--color-fg-brand-primary, #46afb8)',
              borderColor: 'var(--color-fg-brand-primary, #46afb8)',
              color: '#ffffff',
            }}
          >
            Publish
          </Button>
        </div>
      </header>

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
            <footer
              data-testid="agent-studio-footer"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                flexShrink: 0,
                minHeight: 0,
                padding: '0.75rem 1.5rem',
                boxSizing: 'border-box',
                borderTop: '1px solid var(--color-border-secondary, #e5e7eb)',
                background: 'var(--color-bg-primary, #ffffff)',
                position: 'relative',
                zIndex: 1,
              }}
            >
              <Button type="button" variant="ghost" isDisabled={isFirst} onPress={onPrevious}>
                Previous
              </Button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
                <Button type="button" variant="secondary" isDisabled={!canSaveDraft} onPress={onSaveDraft}>
                  Save draft
                </Button>
                {showSaveAgent ? (
                  <Button
                    type="button"
                    variant="secondary"
                    data-testid="studio-save-agent"
                    isDisabled={!canSaveAgent || isSavingAgent}
                    onPress={onSaveAgent}
                  >
                    {isSavingAgent ? 'Saving…' : 'Save'}
                  </Button>
                ) : null}
                {showSkip ? (
                  <Button
                    type="button"
                    variant="secondary"
                    data-testid="studio-skip-step"
                    onPress={onSkip}
                  >
                    Skip
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="primary"
                  isDisabled={!canContinue}
                  onPress={onContinue}
                  style={{
                    background: 'var(--gradient-linear-01)',
                    borderColor: 'transparent',
                  }}
                >
                  {currentStep === 'review' ? 'Save & Finish' : 'Continue'}
                </Button>
              </div>
            </footer>
          ) : null}
        </div>
      </div>
    </div>
  );
};
