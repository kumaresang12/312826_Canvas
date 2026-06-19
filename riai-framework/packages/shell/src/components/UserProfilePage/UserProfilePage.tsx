import React from 'react';
import { useAuth } from '../../hooks/useAuth';

/**
 * Shell-native user profile page.
 *
 * This page is owned entirely by the shell — no plugin registers it.
 */
export const UserProfilePage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div style={{ padding: 24, maxWidth: 560 }}>
      <h1
        style={{
          fontSize: 22,
          fontWeight: 700,
          marginBottom: 4,
          color: 'var(--riai-text-primary)',
        }}
      >
        User Profile
      </h1>
      <p
        style={{
          fontSize: 13,
          color: 'var(--riai-text-secondary)',
          marginBottom: 28,
        }}
      >
        Shell-native page — not registered by any plugin.
      </p>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          marginBottom: 28,
          padding: 16,
          background: 'var(--riai-surface-variant)',
          borderRadius: 8,
          border: '1px solid var(--riai-divider)',
        }}
      >
        <Row label="Email" value={user?.email ?? '—'} />
        <Row label="Name" value={user?.name ?? '—'} />
        <Row label="Groups" value={user?.groups?.join(', ') || 'none'} />
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
    <span
      style={{
        width: 64,
        flexShrink: 0,
        color: 'var(--riai-text-secondary)',
        fontWeight: 500,
      }}
    >
      {label}
    </span>
    <span style={{ color: 'var(--riai-text-primary)' }}>{value}</span>
  </div>
);
