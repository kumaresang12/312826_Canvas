import React from 'react';
import { Button } from '@riai/canvas-ui';

export type AgentReadyPanelProps = {
  agentName: string;
  agentId: string;
  deployUrl?: string | null;
  published?: boolean;
  onBack: () => void;
};

/**
 * @deprecated Prefer TryAgentScreen for Test / post-warmup. Kept for reference.
 * Post-warmup status panel — replaced by live chat TryAgentScreen.
 */
export const AgentReadyPanel: React.FC<AgentReadyPanelProps> = ({
  agentName,
  agentId,
  deployUrl,
  published = false,
  onBack,
}) => (
  <div
    data-testid="studio-agent-ready"
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      flex: 1,
      minHeight: 0,
      width: '100%',
      padding: '3rem 1.5rem',
      boxSizing: 'border-box',
      textAlign: 'center',
      background: 'var(--color-bg-primary, #ffffff)',
    }}
  >
    <p
      style={{
        margin: 0,
        fontSize: 20,
        fontWeight: 700,
        color: 'var(--color-text-primary, #1e293b)',
      }}
    >
      {published
        ? `${agentName || 'Your agent'} is published`
        : `${agentName || 'Your agent'} is ready to test`}
    </p>
    <p
      style={{
        margin: 0,
        maxWidth: 440,
        fontSize: 14,
        lineHeight: 1.45,
        color: 'var(--color-text-secondary, #64748b)',
      }}
    >
      {published
        ? 'The agent is live. You can return to Review or keep testing.'
        : 'Build and warmup finished. Use Publish in the header when you are ready to go live.'}
    </p>
    <p
      style={{
        margin: 0,
        fontSize: 12,
        color: 'var(--color-text-tertiary, #94a3b8)',
        wordBreak: 'break-all',
      }}
    >
      Agent ID: {agentId}
      {deployUrl ? ` · ${deployUrl}` : ''}
    </p>
    <Button type="button" variant="secondary" size="sm" onPress={onBack}>
      Back to Review
    </Button>
  </div>
);
