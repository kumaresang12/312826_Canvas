import React from 'react';

/** Static GENERAL mode pill — Simple / Expert toggle removed from Lovable. */
export const GeneralModeBadge: React.FC = () => (
  <span
    data-testid="studio-general-badge"
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '3px 10px',
      borderRadius: 999,
      background: 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.15))',
      color: 'var(--color-fg-brand-primary, #46afb8)',
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: '0.06em',
      lineHeight: 1.3,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
    }}
  >
    General
  </span>
);
