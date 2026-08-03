import React from 'react';
import { Button, TextField, Toggle } from '@riai/canvas-ui';
import type { StudioKnowledgeLinkState } from '../../types/studio';
import {
  KNOWLEDGE_AUTH_OPTIONS,
  KNOWLEDGE_CRAWL_MODE_OPTIONS,
  KNOWLEDGE_EMBEDDING_MODEL_OPTIONS,
  KNOWLEDGE_SYNC_FREQUENCY_OPTIONS,
  KNOWLEDGE_URL_TYPE_OPTIONS,
} from '../../types/studio';
import { StudioSelectField } from './StudioSelectField';
import { StudioTextArea } from './StudioTextArea';
import { ChevronDownIcon } from './StudioIcons';

export type KnowledgeLinksPanelProps = {
  state: StudioKnowledgeLinkState;
  onChange: (state: StudioKnowledgeLinkState) => void;
};

const cardStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  width: '100%',
  boxSizing: 'border-box',
  padding: '14px 16px',
  borderRadius: 12,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
} as const;

const cardTitleStyle = {
  margin: 0,
  fontSize: 14,
  fontWeight: 600,
  color: 'var(--color-text-primary, #0f172a)',
} as const;

const sectionLabelStyle = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase' as const,
  color: 'var(--color-text-tertiary, #94a3b8)',
};

const ChoiceChip: React.FC<{
  label: string;
  active: boolean;
  onClick: () => void;
}> = ({ label, active, onClick }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    style={{
      margin: 0,
      padding: '8px 14px',
      borderRadius: 8,
      border: `1px solid ${
        active
          ? 'var(--color-border-brand-solid, #46afb8)'
          : 'var(--color-border-secondary, #e5e7eb)'
      }`,
      background: active
        ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.12))'
        : 'var(--color-bg-primary, #ffffff)',
      color: active
        ? 'var(--color-fg-brand-primary, #46afb8)'
        : 'var(--color-text-secondary, #6b7280)',
      font: 'inherit',
      fontSize: 13,
      fontWeight: 500,
      cursor: 'pointer',
      whiteSpace: 'nowrap',
    }}
  >
    {label}
  </button>
);

const ToggleRow: React.FC<{
  label: string;
  isSelected: boolean;
  onChange: (value: boolean) => void;
}> = ({ label, isSelected, onChange }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      minWidth: 0,
    }}
  >
    <span style={{ fontSize: 13, color: 'var(--color-text-primary, #0f172a)' }}>{label}</span>
    <Toggle aria-label={label} isSelected={isSelected} onChange={onChange} />
  </div>
);

/** Lovable Links source panel — URL / crawl / content / sync. */
export const KnowledgeLinksPanel: React.FC<KnowledgeLinksPanelProps> = ({ state, onChange }) => {
  const patch = (partial: Partial<StudioKnowledgeLinkState>) => onChange({ ...state, ...partial });
  const canPreview = state.websiteUrl.trim().length > 0;
  const parseNumber = (raw: string, fallback: number) => {
    const next = Number(raw);
    return Number.isFinite(next) ? next : fallback;
  };

  return (
    <div
      data-testid="studio-knowledge-links"
      style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}
    >
      <section style={cardStyle} aria-labelledby="knowledge-url-config-title">
        <h3 id="knowledge-url-config-title" style={cardTitleStyle}>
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
          <TextField
            label="Website URL"
            aria-label="Website URL"
            placeholder="https://docs.example.com"
            value={state.websiteUrl}
            onChange={(websiteUrl) => patch({ websiteUrl })}
          />
          <Button type="button" variant="secondary" size="md" onPress={() => undefined}>
            Test URL
          </Button>
          <StudioSelectField
            label="URL type"
            value={state.urlType}
            options={KNOWLEDGE_URL_TYPE_OPTIONS}
            onChange={(urlType) =>
              patch({ urlType: urlType as StudioKnowledgeLinkState['urlType'] })
            }
          />
        </div>
      </section>

      <section style={cardStyle} aria-labelledby="knowledge-crawl-title">
        <h3 id="knowledge-crawl-title" style={cardTitleStyle}>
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

      <section style={cardStyle} aria-labelledby="knowledge-content-title">
        <h3 id="knowledge-content-title" style={cardTitleStyle}>
          Content selection
        </h3>
        <span style={sectionLabelStyle}>Include</span>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '12px 20px',
          }}
        >
          <ToggleRow label="Text content" isSelected={state.includeText} onChange={(includeText) => patch({ includeText })} />
          <ToggleRow label="PDFs" isSelected={state.includePdfs} onChange={(includePdfs) => patch({ includePdfs })} />
          <ToggleRow
            label="Images (OCR)"
            isSelected={state.includeImagesOcr}
            onChange={(includeImagesOcr) => patch({ includeImagesOcr })}
          />
          <ToggleRow label="Tables" isSelected={state.includeTables} onChange={(includeTables) => patch({ includeTables })} />
          <ToggleRow label="FAQs" isSelected={state.includeFaqs} onChange={(includeFaqs) => patch({ includeFaqs })} />
        </div>
        <div
          aria-hidden
          style={{ height: 1, background: 'var(--color-border-secondary, #e5e7eb)' }}
        />
        <span style={sectionLabelStyle}>Exclude</span>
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

      <section style={cardStyle} aria-labelledby="knowledge-sync-title">
        <h3 id="knowledge-sync-title" style={cardTitleStyle}>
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
            value={state.syncFrequency}
            options={KNOWLEDGE_SYNC_FREQUENCY_OPTIONS}
            onChange={(syncFrequency) =>
              patch({
                syncFrequency: syncFrequency as StudioKnowledgeLinkState['syncFrequency'],
              })
            }
          />
          <Button type="button" variant="secondary" onPress={() => undefined}>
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
              <div style={{ ...sectionLabelStyle, marginBottom: 4 }}>{item.label}</div>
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

      <section style={cardStyle} aria-labelledby="knowledge-auth-title">
        <h3 id="knowledge-auth-title" style={cardTitleStyle}>
          Authentication
        </h3>
        <StudioSelectField
          label="Authentication"
          value={state.authentication}
          options={KNOWLEDGE_AUTH_OPTIONS}
          onChange={(authentication) =>
            patch({ authentication: authentication as StudioKnowledgeLinkState['authentication'] })
          }
        />
      </section>

      <section style={cardStyle}>
        <button
          type="button"
          aria-expanded={state.advancedOpen}
          onClick={() => patch({ advancedOpen: !state.advancedOpen })}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            margin: 0,
            padding: 0,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            font: 'inherit',
            color: 'var(--color-text-primary, #0f172a)',
          }}
        >
          <span style={cardTitleStyle}>Advanced options</span>
          <span
            aria-hidden
            style={{
              display: 'inline-flex',
              transform: state.advancedOpen ? 'rotate(180deg)' : undefined,
              color: 'var(--color-fg-tertiary)',
            }}
          >
            <ChevronDownIcon />
          </span>
        </button>
        {state.advancedOpen ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 12,
              }}
            >
              <TextField
                label="Chunk size"
                aria-label="Chunk size"
                value={String(state.chunkSize)}
                onChange={(value) =>
                  patch({ chunkSize: Math.max(1, parseNumber(value, state.chunkSize)) })
                }
              />
              <TextField
                label="Chunk overlap"
                aria-label="Chunk overlap"
                value={String(state.chunkOverlap)}
                onChange={(value) =>
                  patch({ chunkOverlap: Math.max(0, parseNumber(value, state.chunkOverlap)) })
                }
              />
              <StudioSelectField
                label="Embedding model"
                value={state.embeddingModel}
                options={KNOWLEDGE_EMBEDDING_MODEL_OPTIONS}
                onChange={(embeddingModel) =>
                  patch({
                    embeddingModel:
                      embeddingModel as StudioKnowledgeLinkState['embeddingModel'],
                  })
                }
              />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '12px 20px',
              }}
            >
              <ToggleRow
                label="Language detection"
                isSelected={state.languageDetection}
                onChange={(languageDetection) => patch({ languageDetection })}
              />
              <ToggleRow
                label="Remove duplicate content"
                isSelected={state.removeDuplicateContent}
                onChange={(removeDuplicateContent) => patch({ removeDuplicateContent })}
              />
              <ToggleRow
                label="Ignore navigation, header & footer"
                isSelected={state.ignoreChrome}
                onChange={(ignoreChrome) => patch({ ignoreChrome })}
              />
            </div>
          </div>
        ) : null}
      </section>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 8,
        }}
      >
        <Button type="button" variant="ghost" onPress={() => undefined}>
          Cancel
        </Button>
        <Button type="button" variant="secondary" isDisabled={!canPreview} onPress={() => undefined}>
          Preview content
        </Button>
        <Button type="button" variant="secondary" onPress={() => undefined}>
          Save as draft
        </Button>
        <Button
          type="button"
          variant="primary"
          onPress={() => undefined}
          style={{
            background: 'var(--gradient-linear-01)',
            borderColor: 'transparent',
          }}
        >
          Add knowledge source
        </Button>
      </div>
    </div>
  );
};
