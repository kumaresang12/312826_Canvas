import React from 'react';
import { Input } from '@riai/canvas-ui';
import { parseNumber } from './styles';
import type { AgentSettingsSectionProps } from './types';

export const RuntimeSection: React.FC<AgentSettingsSectionProps> = ({ state, patch }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gap: 12,
    }}
  >
    <Input
      label="Request timeout (s)"
      aria-label="Request timeout (s)"
      size="sm"
      value={String(state.requestTimeout)}
      onChange={(value) =>
        patch({ requestTimeout: Math.max(1, parseNumber(value, state.requestTimeout)) })
      }
    />
    <Input
      label="Max session (mins)"
      aria-label="Max session (mins)"
      size="sm"
      value={String(state.maxSession)}
      onChange={(value) =>
        patch({ maxSession: Math.max(1, parseNumber(value, state.maxSession)) })
      }
    />
  </div>
);
