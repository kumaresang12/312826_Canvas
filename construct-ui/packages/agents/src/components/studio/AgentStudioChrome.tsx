import React from 'react';
import { Button } from '@riai/canvas-ui';
import { GeneralModeBadge } from './ModeToggle';
import { PlayIcon, SaveIcon, RocketIcon } from './StudioIcons';

/** Solid teal — Publish (design screenshot). */
const PUBLISH_TEAL = '#31c1b1';
/** Teal → amber — Continue / Save & Finish (design screenshot). */
const CONTINUE_GRADIENT = 'linear-gradient(90deg, #31c1b1 0%, #f5a623 100%)';

export type AgentStudioHeaderProps = {
  agentTitle: string;
  canTest: boolean;
  canHeaderSave: boolean;
  headerSaveLabel: string;
  canPublish: boolean;
  onTest: () => void;
  onHeaderSave: () => void;
  onPublish: () => void;
};

export const AgentStudioHeader: React.FC<AgentStudioHeaderProps> = ({
  agentTitle,
  canTest,
  canHeaderSave,
  headerSaveLabel,
  canPublish,
  onTest,
  onHeaderSave,
  onPublish,
}) => (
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
        color="secondary"
        size="sm"
        iconLeading={PlayIcon}
        data-testid="studio-header-test"
        isDisabled={!canTest}
        onPress={onTest}
      >
        Test
      </Button>
      <Button
        type="button"
        color="secondary"
        size="sm"
        iconLeading={SaveIcon}
        data-testid="studio-header-save"
        isDisabled={!canHeaderSave}
        onPress={onHeaderSave}
      >
        {headerSaveLabel}
      </Button>
      <Button
        type="button"
        color="primary"
        size="sm"
        iconLeading={RocketIcon}
        data-testid="studio-header-publish"
        isDisabled={!canPublish}
        onPress={onPublish}
        style={{
          background: PUBLISH_TEAL,
          borderColor: 'transparent',
          color: '#ffffff',
        }}
      >
        Publish
      </Button>
    </div>
  </header>
);

export type AgentStudioFooterProps = {
  isFirst: boolean;
  canContinue: boolean;
  canSaveDraft: boolean;
  showSaveAgent: boolean;
  canSaveAgent: boolean;
  isSavingAgent: boolean;
  showSkip: boolean;
  continueLabel: string;
  onPrevious: () => void;
  onSaveDraft: () => void;
  onSaveAgent?: () => void;
  onSkip?: () => void;
  onContinue: () => void;
};

export const AgentStudioFooter: React.FC<AgentStudioFooterProps> = ({
  isFirst,
  canContinue,
  canSaveDraft,
  showSaveAgent,
  canSaveAgent,
  isSavingAgent,
  showSkip,
  continueLabel,
  onPrevious,
  onSaveDraft,
  onSaveAgent,
  onSkip,
  onContinue,
}) => (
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
    <Button type="button" color="tertiary" isDisabled={isFirst} onPress={onPrevious}>
      Previous
    </Button>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
      <Button type="button" color="secondary" isDisabled={!canSaveDraft} onPress={onSaveDraft}>
        Save draft
      </Button>
      {showSaveAgent ? (
        <Button
          type="button"
          color="secondary"
          data-testid="studio-save-agent"
          isDisabled={!canSaveAgent || isSavingAgent}
          onPress={onSaveAgent}
        >
          {isSavingAgent ? 'Saving…' : 'Save'}
        </Button>
      ) : null}
      {showSkip ? (
        <Button type="button" color="secondary" data-testid="studio-skip-step" onPress={onSkip}>
          Skip
        </Button>
      ) : null}
      <Button
        type="button"
        color="primary"
        isDisabled={!canContinue}
        onPress={onContinue}
        style={{
          background: CONTINUE_GRADIENT,
          borderColor: 'transparent',
          color: '#ffffff',
          boxShadow: 'var(--shadow-xs, 0 1px 2px rgba(16, 24, 40, 0.08))',
        }}
      >
        {continueLabel}
      </Button>
    </div>
  </footer>
);
