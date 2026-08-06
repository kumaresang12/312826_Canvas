import React from 'react';
import { Input } from '@riai/canvas-ui';
import type { StudioKnowledgeLinkState } from '../../../types/studio';
import {
  KNOWLEDGE_AUTH_OPTIONS,
  KNOWLEDGE_EMBEDDING_MODEL_OPTIONS,
} from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { ChevronDownIcon } from '../StudioIcons';
import { ToggleRow } from './ToggleRow';
import {
  knowledgeCardStyle,
  knowledgeCardTitleStyle,
  parseKnowledgeNumber,
} from './styles';
import type { KnowledgeLinksSectionProps } from './types';

export const AuthSection: React.FC<KnowledgeLinksSectionProps> = ({ state, patch }) => (
  <section style={knowledgeCardStyle} aria-labelledby="knowledge-auth-title">
    <h3 id="knowledge-auth-title" style={knowledgeCardTitleStyle}>
      Authentication
    </h3>
    <StudioSelectField
      label="Authentication"
      size="sm"
      value={state.authentication}
      options={KNOWLEDGE_AUTH_OPTIONS}
      onChange={(authentication) =>
        patch({ authentication: authentication as StudioKnowledgeLinkState['authentication'] })
      }
    />
  </section>
);

export const AdvancedOptionsSection: React.FC<KnowledgeLinksSectionProps> = ({
  state,
  patch,
}) => (
  <section style={knowledgeCardStyle}>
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
      <span style={knowledgeCardTitleStyle}>Advanced options</span>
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
          <Input
            label="Chunk size"
            aria-label="Chunk size"
            size="sm"
            value={String(state.chunkSize)}
            onChange={(value) =>
              patch({ chunkSize: Math.max(1, parseKnowledgeNumber(value, state.chunkSize)) })
            }
          />
          <Input
            label="Chunk overlap"
            aria-label="Chunk overlap"
            size="sm"
            value={String(state.chunkOverlap)}
            onChange={(value) =>
              patch({
                chunkOverlap: Math.max(0, parseKnowledgeNumber(value, state.chunkOverlap)),
              })
            }
          />
          <StudioSelectField
            label="Embedding model"
            size="sm"
            value={state.embeddingModel}
            options={KNOWLEDGE_EMBEDDING_MODEL_OPTIONS}
            onChange={(embeddingModel) =>
              patch({
                embeddingModel: embeddingModel as StudioKnowledgeLinkState['embeddingModel'],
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
);
