import React from 'react';
import { StudioTextArea } from '../StudioTextArea';
import { ToggleRow } from './ToggleRow';
import {
  knowledgeCardStyle,
  knowledgeCardTitleStyle,
  knowledgeSectionLabelStyle,
} from './styles';
import type { KnowledgeLinksSectionProps } from './types';

export const ContentSelectionSection: React.FC<KnowledgeLinksSectionProps> = ({
  state,
  patch,
}) => (
  <section style={knowledgeCardStyle} aria-labelledby="knowledge-content-title">
    <h3 id="knowledge-content-title" style={knowledgeCardTitleStyle}>
      Content selection
    </h3>
    <span style={knowledgeSectionLabelStyle}>Include</span>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: '12px 20px',
      }}
    >
      <ToggleRow
        label="Text content"
        isSelected={state.includeText}
        onChange={(includeText) => patch({ includeText })}
      />
      <ToggleRow
        label="PDFs"
        isSelected={state.includePdfs}
        onChange={(includePdfs) => patch({ includePdfs })}
      />
      <ToggleRow
        label="Images (OCR)"
        isSelected={state.includeImagesOcr}
        onChange={(includeImagesOcr) => patch({ includeImagesOcr })}
      />
      <ToggleRow
        label="Tables"
        isSelected={state.includeTables}
        onChange={(includeTables) => patch({ includeTables })}
      />
      <ToggleRow
        label="FAQs"
        isSelected={state.includeFaqs}
        onChange={(includeFaqs) => patch({ includeFaqs })}
      />
    </div>
    <div
      aria-hidden
      style={{ height: 1, background: 'var(--color-border-secondary, #e5e7eb)' }}
    />
    <span style={knowledgeSectionLabelStyle}>Exclude</span>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: '12px 20px',
      }}
    >
      <ToggleRow
        label="Login pages"
        isSelected={state.excludeLoginPages}
        onChange={(excludeLoginPages) => patch({ excludeLoginPages })}
      />
      <ToggleRow
        label="Privacy policy"
        isSelected={state.excludePrivacyPolicy}
        onChange={(excludePrivacyPolicy) => patch({ excludePrivacyPolicy })}
      />
      <ToggleRow
        label="Terms & conditions"
        isSelected={state.excludeTerms}
        onChange={(excludeTerms) => patch({ excludeTerms })}
      />
    </div>
    <StudioTextArea
      label="Ignore URL patterns"
      placeholder={'One glob per line, e.g. /blog/*\n*/archive/*'}
      value={state.ignoreUrlPatterns}
      onChange={(ignoreUrlPatterns) => patch({ ignoreUrlPatterns })}
      rows={3}
    />
  </section>
);
