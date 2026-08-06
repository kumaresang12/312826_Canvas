import React from 'react';
import { Button } from '@riai/canvas-ui';
import { ArrowLeftIcon } from '../StudioIcons';
import type { TryAgentActiveTab } from './types';
import { tryAgentTabStyle } from './types';

export type TryAgentHeaderProps = {
  agentName: string;
  agentLetter: string;
  published: boolean;
  deployUrl?: string | null;
  activeTab: TryAgentActiveTab;
  onBack: () => void;
  onTabChange: (tab: TryAgentActiveTab) => void;
};

export const TryAgentHeader: React.FC<TryAgentHeaderProps> = ({
  agentName,
  agentLetter,
  published,
  deployUrl,
  activeTab,
  onBack,
  onTabChange,
}) => (
  <div style={{ padding: '12px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
    <Button
      type="button"
      color="tertiary"
      size="sm"
      iconLeading={ArrowLeftIcon}
      onPress={onBack}
    >
      Back to builder
    </Button>

    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div
          aria-hidden
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            background: 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.15))',
            color: 'var(--color-fg-brand-primary, #46afb8)',
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          {agentLetter}
        </div>
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 700,
              color: 'var(--color-text-primary, #1e293b)',
            }}
          >
            Try this agent
          </h2>
          <p
            style={{
              margin: '2px 0 0',
              fontSize: 12,
              color: 'var(--color-text-tertiary, #94a3b8)',
            }}
          >
            {agentName || 'Agent'}
            {published ? ' · Published' : ' · Ready to test'}
            {deployUrl ? ` · ${deployUrl}` : ''}
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="Test views" style={{ display: 'flex', gap: 4 }}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'chat'}
          data-testid="try-agent-tab-chat"
          style={tryAgentTabStyle(activeTab === 'chat')}
          onClick={() => onTabChange('chat')}
        >
          Chat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'eval'}
          data-testid="try-agent-tab-eval"
          style={tryAgentTabStyle(activeTab === 'eval')}
          onClick={() => onTabChange('eval')}
        >
          Eval suite
        </button>
      </div>
    </div>
  </div>
);
