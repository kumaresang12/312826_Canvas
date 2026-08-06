import React from 'react';
import { Button, Input } from '@riai/canvas-ui';
import type { StudioKnowledgeConnectorState } from '../../types/studio';
import {
  KNOWLEDGE_CONNECTORS_BY_CATEGORY,
  KNOWLEDGE_CONNECTOR_CATEGORIES,
  type StudioKnowledgeConnectorCategory,
} from '../../types/studio';
import { StudioSelectField } from './StudioSelectField';

export type KnowledgeConnectorsPanelProps = {
  state: StudioKnowledgeConnectorState;
  onChange: (state: StudioKnowledgeConnectorState) => void;
};

/**
 * Lovable "Connectors & APIs" knowledge source panel.
 * @see https://lovable.dev/projects/46b35f65-2254-4878-9d28-b7978b34c993
 */
export const KnowledgeConnectorsPanel: React.FC<KnowledgeConnectorsPanelProps> = ({
  state,
  onChange,
}) => {
  const patch = (partial: Partial<StudioKnowledgeConnectorState>) =>
    onChange({ ...state, ...partial });

  const category = state.category as StudioKnowledgeConnectorCategory | '';
  const connectorOptions =
    category && category in KNOWLEDGE_CONNECTORS_BY_CATEGORY
      ? KNOWLEDGE_CONNECTORS_BY_CATEGORY[category]
      : [];

  return (
    <div
      data-testid="studio-knowledge-connectors"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}
    >
      <StudioSelectField
        label="Connector Category"
        placeholder="Select a category..."
        size="sm"
        value={state.category}
        options={KNOWLEDGE_CONNECTOR_CATEGORIES}
        onChange={(nextCategory) =>
          patch({
            category: nextCategory,
            connector: '',
          })
        }
      />

      <StudioSelectField
        label="Connector"
        placeholder={state.category ? 'Select a connector...' : 'Select a category first'}
        size="sm"
        value={state.connector}
        options={connectorOptions}
        onChange={(connector) => patch({ connector })}
      />

      <Input
        label="Custom API endpoint (optional)"
        aria-label="Custom API endpoint (optional)"
        placeholder="https://api.example.com/v1/search"
        size="sm"
        value={state.customApiEndpoint}
        onChange={(customApiEndpoint) => patch({ customApiEndpoint })}
      />

      <div>
        <Button
          type="button"
          color="primary"
          onPress={() => undefined}
          style={{
            background: 'var(--color-fg-brand-primary, #46afb8)',
            borderColor: 'transparent',
          }}
        >
          Add source
        </Button>
      </div>
    </div>
  );
};
