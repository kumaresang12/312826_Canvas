import React from 'react';
import type { StudioKnowledgeLinkState } from '../../types/studio';
import { AdvancedOptionsSection, AuthSection } from './knowledge/AuthAndAdvancedSections';
import { ContentSelectionSection } from './knowledge/ContentSelectionSection';
import { CrawlSettingsSection } from './knowledge/CrawlSettingsSection';
import { KnowledgeLinksActions } from './knowledge/KnowledgeLinksActions';
import { SyncSection } from './knowledge/SyncSection';
import { UrlConfigSection } from './knowledge/UrlConfigSection';

export type KnowledgeLinksPanelProps = {
  state: StudioKnowledgeLinkState;
  onChange: (state: StudioKnowledgeLinkState) => void;
};

/** Lovable Links source panel — URL / crawl / content / sync. */
export const KnowledgeLinksPanel: React.FC<KnowledgeLinksPanelProps> = ({ state, onChange }) => {
  const patch = (partial: Partial<StudioKnowledgeLinkState>) => onChange({ ...state, ...partial });
  const canPreview = state.websiteUrl.trim().length > 0;

  return (
    <div
      data-testid="studio-knowledge-links"
      style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}
    >
      <UrlConfigSection state={state} patch={patch} />
      <CrawlSettingsSection state={state} patch={patch} />
      <ContentSelectionSection state={state} patch={patch} />
      <SyncSection state={state} patch={patch} />
      <AuthSection state={state} patch={patch} />
      <AdvancedOptionsSection state={state} patch={patch} />
      <KnowledgeLinksActions canPreview={canPreview} />
    </div>
  );
};
