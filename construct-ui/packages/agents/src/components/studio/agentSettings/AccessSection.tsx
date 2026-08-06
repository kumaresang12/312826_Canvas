import React from 'react';
import { Input } from '@riai/canvas-ui';
import { SegmentedControl } from './SegmentedControl';
import type { AgentSettingsSectionProps } from './types';

export const AccessSection: React.FC<AgentSettingsSectionProps> = ({ state, patch }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <span
      style={{
        fontSize: 14,
        fontWeight: 500,
        color: 'var(--color-text-primary, #0f172a)',
      }}
    >
      Who can run this agent
    </span>
    <SegmentedControl value={state.accessWho} onChange={(accessWho) => patch({ accessWho })} />
    {state.accessWho === 'users' ? (
      <Input
        aria-label="Specific users"
        placeholder="alice@co.com, bob@co.com"
        size="sm"
        value={state.allowedUsers}
        onChange={(allowedUsers) => patch({ allowedUsers })}
      />
    ) : null}
  </div>
);
