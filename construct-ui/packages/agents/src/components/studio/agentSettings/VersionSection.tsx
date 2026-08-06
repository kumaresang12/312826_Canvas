import React from 'react';
import { Badge, Input, Toggle } from '@riai/canvas-ui';
import { AGENT_VERSION_HISTORY } from '../../../types/studio';
import { StudioTextArea } from '../StudioTextArea';
import type { AgentSettingsSectionProps } from './types';

export const VersionSection: React.FC<AgentSettingsSectionProps> = ({ state, patch }) => (
  <>
    <Input
      label="Version"
      aria-label="Version"
      size="sm"
      value={state.version}
      onChange={(version) => patch({ version })}
    />
    <StudioTextArea
      label="Release notes"
      placeholder="What changed in this version"
      value={state.releaseNotes}
      onChange={(releaseNotes) => patch({ releaseNotes })}
      rows={3}
    />
    <div
      style={{
        height: 1,
        background: 'var(--color-border-secondary, #e5e7eb)',
        margin: '2px 0',
      }}
    />
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>
          Version control
        </span>
        <span style={{ fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
          Maintain multiple versions of your agent, switch between versions, and restore a previous
          version whenever needed.
        </span>
      </div>
      <Toggle
        aria-label="Version control"
        isSelected={state.versionControlEnabled}
        onChange={(versionControlEnabled) => patch({ versionControlEnabled })}
      />
    </div>
    {state.versionControlEnabled ? (
      <div
        data-testid="studio-version-history"
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
      >
        {AGENT_VERSION_HISTORY.map((entry) => (
          <div
            key={entry.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 10,
              border: '1px solid var(--color-border-secondary, #e5e7eb)',
              background: 'var(--color-bg-primary, #ffffff)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--color-text-primary, #0f172a)',
                }}
              >
                {entry.title}
              </span>
              <span style={{ color: 'var(--color-text-tertiary, #94a3b8)', fontSize: 13 }}>
                · {entry.description}
              </span>
              {entry.active ? (
                <Badge color="brand" size="sm">
                  ACTIVE
                </Badge>
              ) : null}
            </div>
            <span
              style={{
                flexShrink: 0,
                fontSize: 12,
                color: 'var(--color-text-tertiary, #94a3b8)',
              }}
            >
              {entry.author} · {entry.at}
            </span>
          </div>
        ))}
      </div>
    ) : null}
  </>
);
