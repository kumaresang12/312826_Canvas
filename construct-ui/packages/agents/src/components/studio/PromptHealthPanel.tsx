import React from 'react';
import type { PromptHealthAssessment } from '../../types/studio';
import { PROMPT_HEALTH_PILLS } from '../../types/studio';

/** Local prompt-health card shown under Style when a system prompt exists. */
export const PromptHealthPanel: React.FC<{ health: PromptHealthAssessment }> = ({ health }) => (
  <div
    data-testid="studio-prompt-health"
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      padding: '12px 14px',
      borderRadius: 12,
      border: '1px solid var(--color-border-secondary, #e5e7eb)',
      background: 'var(--color-bg-secondary, #f8fafc)',
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <span style={{ fontSize: 13, color: 'var(--color-text-secondary, #475569)' }}>
        Prompt health:{' '}
        <strong style={{ color: 'var(--color-text-primary, #0f172a)' }}>{health.scoreLabel}</strong>
      </span>
      <span
        style={{
          fontSize: 12,
          fontWeight: 500,
          color: 'var(--color-fg-brand-primary, #46afb8)',
        }}
      >
        {health.rating}
      </span>
    </div>
    <div
      role="progressbar"
      aria-valuenow={health.score}
      aria-valuemin={0}
      aria-valuemax={10}
      aria-label="Prompt health score"
      style={{
        height: 6,
        borderRadius: 99,
        background: 'var(--color-bg-primary, #ffffff)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: `${(health.score / 10) * 100}%`,
          height: '100%',
          borderRadius: 99,
          background: 'var(--gradient-linear-01, linear-gradient(90deg, #46afb8 0%, #d9a439 100%))',
        }}
      />
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {PROMPT_HEALTH_PILLS.map((pill) => {
        const active = health.flags[pill.key];
        return (
          <span
            key={pill.key}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              height: 22,
              paddingInline: 8,
              borderRadius: 9999,
              fontSize: 11,
              fontWeight: 500,
              border: `1px solid ${
                active
                  ? 'var(--color-border-brand, rgba(70, 175, 184, 0.45))'
                  : 'var(--color-border-secondary, #e5e7eb)'
              }`,
              background: active
                ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.12))'
                : 'var(--color-bg-primary, #ffffff)',
              color: active
                ? 'var(--color-fg-brand-primary, #46afb8)'
                : 'var(--color-text-tertiary, #94a3b8)',
            }}
          >
            <span
              aria-hidden
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'currentColor',
                flexShrink: 0,
              }}
            />
            {pill.label}
          </span>
        );
      })}
    </div>
  </div>
);
