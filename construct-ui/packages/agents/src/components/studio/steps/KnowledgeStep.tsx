import React from 'react';
import { Toggle } from '@riai/canvas-ui';
import type { StudioFormState } from '../../../types/studio';
import {
  INTERNET_ACCESS_OPTIONS,
  KNOWLEDGE_SOURCE_TABS,
  toEmUploadPolicyIds,
} from '../../../types/studio';
import { KnowledgeUploadZone } from '../KnowledgeUploadZone';
import { KnowledgeLinksPanel } from '../KnowledgeLinksPanel';
import { KnowledgeConnectorsPanel } from '../KnowledgeConnectorsPanel';
import { StudioSelectField } from '../StudioSelectField';
import { fieldLabelStyle } from '../studioFieldStyles';
import { StepShell } from './StepShell';

export type KnowledgeStepProps = {
  state: StudioFormState;
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>;
};

const fieldStack = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1.25rem',
  width: '100%',
} as const;

/**
 * Knowledge step (General) — source tabs, upload/links, web search.
 * Upload tab: POST /v1/agents/upload-knowledge-file → collection status / delete.
 * Continue is gated by validateKnowledgeStep (disabled when any file status is failed).
 * @see https://lovable.dev/projects/46b35f65-2254-4878-9d28-b7978b34c993
 */
export const KnowledgeStep: React.FC<KnowledgeStepProps> = ({ state, onStateChange }) => {
  /** Functional update — upload fires onChange + onCollectionChange in quick succession. */
  const patch = (partial: Partial<StudioFormState>) =>
    onStateChange((prev) => ({ ...prev, ...partial }));
  const internetHint =
    INTERNET_ACCESS_OPTIONS.find((option) => option.value === state.internetAccess)?.hint ?? '';

  return (
    <StepShell title="Knowledge" subtitle="Upload the documents the agent should learn from.">
      <div style={fieldStack}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={fieldLabelStyle}>Add knowledge from:</span>
          <div
            role="tablist"
            aria-label="Add knowledge from"
            style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
          >
            {KNOWLEDGE_SOURCE_TABS.map((tab) => {
              const active = state.knowledgeSourceTab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => patch({ knowledgeSourceTab: tab.value })}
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
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {state.knowledgeSourceTab === 'upload' ? (
          <KnowledgeUploadZone
            files={state.knowledgeFiles}
            onChange={(knowledgeFiles) => patch({ knowledgeFiles })}
            agentId={state.agentId}
            agentName={state.agentName}
            collection={{
              collectionId: state.knowledgeCollectionId,
              uploadId: state.knowledgeUploadId,
              collectionStatus: state.knowledgeCollectionStatus,
            }}
            onCollectionChange={({ collectionId, uploadId, collectionStatus }) =>
              patch({
                knowledgeCollectionId: collectionId,
                knowledgeUploadId: uploadId,
                knowledgeCollectionStatus: collectionStatus,
              })
            }
            policyIds={toEmUploadPolicyIds(state.selectedGuardrailPolicyIds)}
          />
        ) : null}

        {state.knowledgeSourceTab === 'links' ? (
          <KnowledgeLinksPanel
            state={state.knowledgeLink}
            onChange={(knowledgeLink) => patch({ knowledgeLink })}
          />
        ) : null}

        {state.knowledgeSourceTab === 'connectors' ? (
          <KnowledgeConnectorsPanel
            state={state.knowledgeConnector}
            onChange={(knowledgeConnector) => patch({ knowledgeConnector })}
          />
        ) : null}

        {state.knowledgeSourceTab === 'upload' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 4 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: 'var(--color-text-primary, #0f172a)',
                  }}
                >
                  Web Search
                </span>
                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    lineHeight: 1.45,
                    color: 'var(--color-text-secondary, #64748b)',
                  }}
                >
                  Configure how your agent accesses the public internet.{' '}
                  <span style={{ color: 'var(--color-fg-brand-primary, #46afb8)', fontWeight: 500 }}>
                    Learn more
                  </span>
                </p>
              </div>
              <Toggle
                aria-label="Web Search"
                isSelected={state.webSearchEnabled}
                onChange={(webSearchEnabled) => patch({ webSearchEnabled })}
              />
            </div>

            {state.webSearchEnabled ? (
              <StudioSelectField
                label="Internet access"
                size="sm"
                value={state.internetAccess}
                options={INTERNET_ACCESS_OPTIONS}
                onChange={(internetAccess) =>
                  patch({ internetAccess: internetAccess as StudioFormState['internetAccess'] })
                }
                hint={internetHint}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </StepShell>
  );
};
