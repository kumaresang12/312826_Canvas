import React from 'react';
import type { ReviewRow } from './reviewModel';

export type ReviewSectionCardProps = {
  title: string;
  onEdit?: () => void;
  rows?: ReviewRow[];
  emptyMessage?: string;
  children?: React.ReactNode;
  testId?: string;
};

const cardStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  width: '100%',
  boxSizing: 'border-box',
  padding: '18px 20px',
  borderRadius: 12,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
};

/**
 * Lovable review summary card — title + Edit + label/value rows or empty copy.
 */
export const ReviewSectionCard: React.FC<ReviewSectionCardProps> = ({
  title,
  onEdit,
  rows,
  emptyMessage,
  children,
  testId,
}) => (
  <section data-testid={testId} style={cardStyle}>
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: 15,
          fontWeight: 700,
          color: 'var(--color-text-primary, #1e293b)',
        }}
      >
        {title}
      </h3>
      {onEdit ? (
        <button
          type="button"
          onClick={onEdit}
          style={{
            margin: 0,
            padding: 0,
            border: 'none',
            background: 'transparent',
            color: 'var(--color-fg-brand-primary, #46afb8)',
            font: 'inherit',
            fontSize: 13,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Edit
        </button>
      ) : null}
    </header>

    {emptyMessage ? (
      <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary, #64748b)' }}>
        {emptyMessage}
      </p>
    ) : null}

    {rows?.length ? (
      <dl
        style={{
          margin: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(8rem, 11rem) minmax(0, 1fr)',
          columnGap: 16,
          rowGap: 10,
        }}
      >
        {rows.map((row) => (
          <React.Fragment key={row.label}>
            <dt
              style={{
                margin: 0,
                fontSize: 13,
                color: 'var(--color-text-secondary, #64748b)',
              }}
            >
              {row.label}
            </dt>
            <dd
              style={{
                margin: 0,
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--color-text-primary, #1e293b)',
                wordBreak: 'break-word',
              }}
            >
              {row.value}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    ) : null}

    {children}
  </section>
);
