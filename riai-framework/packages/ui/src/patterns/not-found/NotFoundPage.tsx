import React from 'react';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

export interface NotFoundPageProps {
  /** The path that wasn't matched. Displayed in the error message. */
  pathname?: string;
  /** Where the "Back to home" link points. Default: '/' */
  homeHref?: string;
}

/**
 * Dumb 404 page. No router dependency — receives the pathname as a prop.
 *
 * The router-aware shell wrapper (NotFound in @riai/canvas-shell) calls useLocation
 * and passes pathname here. Overrideable via:
 *   componentOverrideRegistry.register('NotFoundPage', MyNotFound, 'my-plugin')
 */
export const NotFoundPage: React.FC<NotFoundPageProps> = (props) => {
  const Override = componentOverrideRegistry.resolve('NotFoundPage') as React.ComponentType<NotFoundPageProps> | null;
  if (Override) return <Override {...props} />;

  const { pathname, homeHref = '/' } = props;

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
          background:
            'linear-gradient(135deg, var(--color-primary, #1976d2), #8b5cf6)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          color: 'transparent',
        }}
      >
        404
      </div>

      <h1
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: 'var(--color-text-primary, #111827)',
          margin: '12px 0 0',
        }}
      >
        Page not found
      </h1>

      <p
        style={{
          fontSize: 14,
          color: 'var(--color-text-secondary, #6b7280)',
          margin: '6px 0 0',
          maxWidth: 420,
        }}
      >
        {pathname ? (
          <>
            We couldn&apos;t find{' '}
            <code
              style={{
                background: 'var(--color-bg-muted, #f3f4f6)',
                padding: '2px 6px',
                borderRadius: 4,
                fontSize: 13,
                color: 'var(--color-text-primary, #111827)',
              }}
            >
              {pathname}
            </code>
            . It may have moved, or the link is wrong.
          </>
        ) : (
          "The page you're looking for doesn't exist or has moved."
        )}
      </p>

      <a
        href={homeHref}
        style={{
          marginTop: 20,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '10px 18px',
          borderRadius: 8,
          textDecoration: 'none',
          background: 'var(--color-primary, #1976d2)',
          color: '#ffffff',
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        ← Back to home
      </a>
    </div>
  );
};
