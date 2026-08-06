import React from 'react';
import { Input, Toggle } from '@riai/canvas-ui';
import type { StudioMemoryStrategy } from '../../../types/studio';
import { MEMORY_STRATEGY_OPTIONS } from '../../../types/studio';
import { fieldLabelStyle } from '../studioFieldStyles';
import { parseNumber } from './styles';
import type { AgentSettingsSectionProps } from './types';

export const MemorySection: React.FC<AgentSettingsSectionProps> = ({ state, patch }) => (
  <>
    <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary, #64748b)' }}>
      How the agent handles what it remembers within and across sessions.
    </p>
    <div
      role="radiogroup"
      aria-label="Memory strategy"
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      {MEMORY_STRATEGY_OPTIONS.map((option) => {
        const active = state.memoryStrategy === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => patch({ memoryStrategy: option.value as StudioMemoryStrategy })}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              width: '100%',
              margin: 0,
              padding: '12px 14px',
              textAlign: 'left',
              borderRadius: 10,
              border: `1px solid ${
                active
                  ? 'var(--color-border-brand-solid, #46afb8)'
                  : 'var(--color-border-secondary, #e5e7eb)'
              }`,
              background: active
                ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.08))'
                : 'var(--color-bg-primary, #ffffff)',
              cursor: 'pointer',
              font: 'inherit',
            }}
          >
            <span
              aria-hidden
              style={{
                width: 16,
                height: 16,
                marginTop: 2,
                borderRadius: 999,
                border: `2px solid ${
                  active
                    ? 'var(--color-fg-brand-primary, #46afb8)'
                    : 'var(--color-border-secondary, #d1d5db)'
                }`,
                boxSizing: 'border-box',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {active ? (
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background: 'var(--color-fg-brand-primary, #46afb8)',
                  }}
                />
              ) : null}
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: 'var(--color-text-primary, #0f172a)',
                }}
              >
                {option.label}
              </span>
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
                {option.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: 12,
      }}
    >
      <Input
        label="Max conversation turns"
        aria-label="Max conversation turns"
        size="sm"
        value={String(state.maxConversationTurns)}
        onChange={(value) =>
          patch({
            maxConversationTurns: Math.max(1, parseNumber(value, state.maxConversationTurns)),
          })
        }
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={fieldLabelStyle}>Persist across sessions</span>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            minHeight: 40,
            padding: '0 12px',
            borderRadius: 8,
            border: '1px solid var(--color-border-secondary, #e5e7eb)',
            background: 'var(--color-bg-secondary, #f9fafb)',
          }}
        >
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary, #6b7280)' }}>
            {state.persistAcrossSessions ? 'On — memory persists' : 'Off — sessions isolated'}
          </span>
          <Toggle
            aria-label="Persist across sessions"
            isSelected={state.persistAcrossSessions}
            onChange={(persistAcrossSessions) => patch({ persistAcrossSessions })}
          />
        </div>
      </div>
    </div>
  </>
);
