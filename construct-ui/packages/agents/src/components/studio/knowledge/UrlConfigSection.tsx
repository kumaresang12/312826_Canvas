import React from 'react';
import { Button, Input } from '@riai/canvas-ui';
import { KNOWLEDGE_URL_TYPE_OPTIONS } from '../../../types/studio';
import type { StudioKnowledgeLinkState } from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { knowledgeCardStyle, knowledgeCardTitleStyle } from './styles';
import type { KnowledgeLinksSectionProps } from './types';

export const UrlConfigSection: React.FC<KnowledgeLinksSectionProps> = ({ state, patch }) => (
  <section style={knowledgeCardStyle} aria-labelledby="knowledge-url-config-title">
    <h3 id="knowledge-url-config-title" style={knowledgeCardTitleStyle}>
      URL configuration
    </h3>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto minmax(9.5rem, 12rem)',
        gap: 12,
        alignItems: 'end',
      }}
    >
      <Input
        label="Website URL"
        aria-label="Website URL"
        placeholder="https://docs.example.com"
        size="sm"
        value={state.websiteUrl}
        onChange={(websiteUrl) => patch({ websiteUrl })}
      />
      <Button type="button" color="secondary" size="md" onPress={() => undefined}>
        Test URL
      </Button>
      <StudioSelectField
        label="URL type"
        size="sm"
        value={state.urlType}
        options={KNOWLEDGE_URL_TYPE_OPTIONS}
        onChange={(urlType) =>
          patch({ urlType: urlType as StudioKnowledgeLinkState['urlType'] })
        }
      />
    </div>
  </section>
);
