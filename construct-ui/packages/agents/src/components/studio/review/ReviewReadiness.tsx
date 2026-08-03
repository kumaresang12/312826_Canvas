import React from 'react';
import type { SimpleStep } from '../../../types/studio';
import { WarningTriangleIcon } from '../StudioIcons';
import type { ReviewReadinessItem } from './reviewModel';

export type ReviewReadinessProps = {
  items: ReviewReadinessItem[];
  onFix: (step: SimpleStep) => void;
};

const cardStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  margin: 0,
  padding: '14px 16px',
  borderRadius: 10,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
  cursor: 'pointer',
  textAlign: 'left',
  width: '100%',
  font: 'inherit',
  boxSizing: 'border-box',
};

/**
 * Lovable DEPLOYMENT READINESS list — warning cards that jump to the blocking step.
 */
export const ReviewReadiness: React.FC<ReviewReadinessProps> = ({ items, onFix }) => (
  <section
    data-testid="studio-review-readiness"
    aria-label="Deployment readiness"
    style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}
  >
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: 'var(--color-text-tertiary, #94a3b8)',
      }}
    >
      Deployment readiness
    </span>

    {items.length === 0 ? (
      <p
        style={{
          margin: 0,
          padding: '14px 16px',
          borderRadius: 10,
          border: '1px solid var(--color-border-secondary, #e5e7eb)',
          fontSize: 13,
          color: 'var(--color-text-secondary, #64748b)',
          background: 'var(--color-bg-primary, #ffffff)',
        }}
      >
        All checks passed. Your agent is ready to publish.
      </p>
    ) : (
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map((item) => (
          <li key={item.id} style={{ margin: 0 }}>
            <button
              type="button"
              style={cardStyle}
              onClick={() => onFix(item.step)}
              aria-label={`${item.message} — ${item.detail}`}
            >
              <span style={{ display: 'inline-flex', flexShrink: 0, marginTop: 2 }}>
                <WarningTriangleIcon />
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: 'var(--color-text-primary, #1e293b)',
                    lineHeight: 1.35,
                  }}
                >
                  {item.message}
                </span>
                <span style={{ fontSize: 12, color: 'var(--color-text-tertiary, #94a3b8)' }}>
                  {item.detail}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    )}
  </section>
);
