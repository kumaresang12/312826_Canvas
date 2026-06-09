import React from 'react';
import { Link, useLocation } from 'react-router-dom';

/**
 * Default 404 page, rendered for any route the shell can't match. Shown inside
 * the active layout (so the sidebar/header stay), with a link back home.
 *
 * Override per app: <AppRoutes notFound={MyNotFound} />.
 */
export const NotFound: React.FC = () => {
  const { pathname } = useLocation();

  return (
    <div
      style={{
        minHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: 48,
        gap: 6,
      }}
    >
      <div
        style={{
          fontSize: 110,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -3,
          background: 'linear-gradient(135deg, var(--riai-primary, #1976d2), #8b5cf6)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          color: 'transparent',
        }}
      >
        404
      </div>

      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--riai-text-primary, #111827)', margin: '12px 0 0' }}>
        Page not found
      </h1>

      <p style={{ fontSize: 14, color: 'var(--riai-text-secondary, #6b7280)', margin: '6px 0 0', maxWidth: 420 }}>
        We couldn’t find{' '}
        <code
          style={{
            background: 'var(--riai-surface-variant, #f3f4f6)',
            padding: '2px 6px',
            borderRadius: 4,
            fontSize: 13,
            color: 'var(--riai-text-primary, #111827)',
          }}
        >
          {pathname}
        </code>
        . It may have moved, or the link is wrong.
      </p>

      <Link
        to="/"
        style={{
          marginTop: 20,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '10px 18px',
          borderRadius: 8,
          textDecoration: 'none',
          background: 'var(--riai-primary, #1976d2)',
          color: '#ffffff',
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        ← Back to home
      </Link>
    </div>
  );
};
