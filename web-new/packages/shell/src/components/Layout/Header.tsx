import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '@canvas/ui';

export const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const { themeMode, toggleTheme } = useTheme();
  const navigate = useNavigate();

  return (
    <header
      style={{
        height: 56,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        borderBottom: '1px solid var(--riai-divider)',
        background: 'var(--riai-surface)',
        flexShrink: 0,
        gap: 16,
      }}
    >
      <span
        onClick={() => navigate('/')}
        style={{
          fontWeight: 700, fontSize: 16, color: 'var(--riai-text-primary)',
          cursor: 'pointer', userSelect: 'none',
        }}
      >
        Canvas
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={toggleTheme}
          title={`Switch to ${themeMode === 'light' ? 'dark' : 'light'} mode`}
          aria-label="Toggle theme"
        >
          {themeMode === 'light' ? '🌙' : '☀️'}
        </button>

        <span style={{ fontSize: 13, color: 'var(--riai-text-secondary)' }}>
          {user?.email ?? 'Not signed in'}
        </span>

        <button onClick={() => void logout()}>Sign out</button>
      </div>
    </header>
  );
};
