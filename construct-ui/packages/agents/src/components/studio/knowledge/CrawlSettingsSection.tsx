import React from 'react';
import { KNOWLEDGE_CRAWL_MODE_OPTIONS } from '../../../types/studio';
import { ChoiceChip } from './ChoiceChip';
import { ToggleRow } from './ToggleRow';
import { knowledgeCardStyle, knowledgeCardTitleStyle } from './styles';
import type { KnowledgeLinksSectionProps } from './types';

export const CrawlSettingsSection: React.FC<KnowledgeLinksSectionProps> = ({ state, patch }) => (
  <section style={knowledgeCardStyle} aria-labelledby="knowledge-crawl-title">
    <h3 id="knowledge-crawl-title" style={knowledgeCardTitleStyle}>
      Crawl settings
    </h3>
    <div role="group" aria-label="Crawl mode" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {KNOWLEDGE_CRAWL_MODE_OPTIONS.map((option) => (
        <ChoiceChip
          key={option.value}
          label={option.label}
          active={state.crawlMode === option.value}
          onClick={() => patch({ crawlMode: option.value })}
        />
      ))}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <ToggleRow
        label="Include subdomains"
        isSelected={state.includeSubdomains}
        onChange={(includeSubdomains) => patch({ includeSubdomains })}
      />
      <ToggleRow
        label="Follow external links"
        isSelected={state.followExternalLinks}
        onChange={(followExternalLinks) => patch({ followExternalLinks })}
      />
    </div>
  </section>
);
