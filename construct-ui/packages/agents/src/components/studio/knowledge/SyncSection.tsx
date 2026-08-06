import React from 'react';
import { Button } from '@riai/canvas-ui';
import type { StudioKnowledgeLinkState } from '../../../types/studio';
import { KNOWLEDGE_SYNC_FREQUENCY_OPTIONS } from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import {
  knowledgeCardStyle,
  knowledgeCardTitleStyle,
  knowledgeSectionLabelStyle,
} from './styles';
import type { KnowledgeLinksSectionProps } from './types';

export const SyncSection: React.FC<KnowledgeLinksSectionProps> = ({ state, patch }) => (
  <section style={knowledgeCardStyle} aria-labelledby="knowledge-sync-title">
    <h3 id="knowledge-sync-title" style={knowledgeCardTitleStyle}>
      Refresh &amp; sync
    </h3>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        gap: 12,
        alignItems: 'end',
      }}
    >
      <StudioSelectField
        label="Sync frequency"
        size="sm"
        value={state.syncFrequency}
        options={KNOWLEDGE_SYNC_FREQUENCY_OPTIONS}
        onChange={(syncFrequency) =>
          patch({
            syncFrequency: syncFrequency as StudioKnowledgeLinkState['syncFrequency'],
          })
        }
      />
      <Button type="button" color="secondary" onPress={() => undefined}>
        Sync now
      </Button>
    </div>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: 12,
      }}
    >
      {[
        { label: 'Last synced', value: state.lastSyncedLabel },
        { label: 'Sync status', value: state.syncStatusLabel },
      ].map((item) => (
        <div
          key={item.label}
          style={{
            padding: '10px 12px',
            borderRadius: 8,
            border: '1px solid var(--color-border-secondary, #e5e7eb)',
            background: 'var(--color-bg-secondary, #f8fafc)',
          }}
        >
          <div style={{ ...knowledgeSectionLabelStyle, marginBottom: 4 }}>{item.label}</div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--color-text-primary, #0f172a)',
            }}
          >
            {item.value}
          </div>
        </div>
      ))}
    </div>
  </section>
);
