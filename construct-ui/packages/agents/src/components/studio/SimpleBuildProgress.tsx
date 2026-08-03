import React from 'react';
import { Button } from '@riai/canvas-ui';

export type SimpleBuildProgressStatus = 'building' | 'warming' | 'failed';

export type SimpleBuildProgressProps = {
  agentName: string;
  message: string | null;
  status: SimpleBuildProgressStatus;
  timedOut?: boolean;
  onRetry?: () => void;
  onCheckStatus?: () => void;
  onDismiss?: () => void;
};

/**
 * Full-area loader after Save & Finish (web SimpleBuildProgress parity).
 */
export const SimpleBuildProgress: React.FC<SimpleBuildProgressProps> = ({
  agentName,
  message,
  status,
  timedOut,
  onRetry,
  onCheckStatus,
  onDismiss,
}) => {
  const isFailed = status === 'failed';
  const title =
    status === 'warming'
      ? `Starting up ${agentName || 'your agent'}…`
      : isFailed
        ? `Couldn't finish setting up ${agentName || 'your agent'}`
        : `Setting up ${agentName || 'your agent'}…`;

  const displayMessage =
    message?.trim() ||
    (timedOut
      ? 'Taking longer than expected — still checking…'
      : isFailed
        ? 'Build failed. Please try again.'
        : 'This usually takes a few minutes…');

  return (
    <div
      data-testid="studio-build-progress"
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        flex: 1,
        minHeight: 0,
        width: '100%',
        padding: '3rem 1.5rem',
        boxSizing: 'border-box',
        textAlign: 'center',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      {!isFailed ? (
        <div
          aria-hidden
          style={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            border: '3px solid var(--color-border-secondary, #e5e7eb)',
            borderTopColor: 'var(--color-fg-brand-primary, #46afb8)',
            animation: 'studio-build-spin 0.8s linear infinite',
          }}
        />
      ) : (
        <div
          aria-hidden
          style={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--color-bg-error-primary, #fef3f2)',
            color: 'var(--color-fg-error-primary, #d92d20)',
            fontWeight: 700,
            fontSize: 20,
          }}
        >
          !
        </div>
      )}

      <p
        style={{
          margin: 0,
          fontSize: 18,
          fontWeight: 600,
          color: 'var(--color-text-primary, #1e293b)',
        }}
      >
        {title}
      </p>
      <p
        style={{
          margin: 0,
          maxWidth: 420,
          fontSize: 14,
          lineHeight: 1.45,
          color: isFailed
            ? 'var(--color-fg-error-primary, #d92d20)'
            : 'var(--color-text-secondary, #64748b)',
        }}
      >
        {displayMessage}
      </p>

      {(isFailed || timedOut) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {timedOut && onCheckStatus ? (
            <Button type="button" variant="primary" size="sm" onPress={onCheckStatus}>
              Check Status
            </Button>
          ) : null}
          {isFailed && onRetry ? (
            <Button type="button" variant="primary" size="sm" onPress={onRetry}>
              Retry Build
            </Button>
          ) : null}
          {onDismiss ? (
            <Button type="button" variant="secondary" size="sm" onPress={onDismiss}>
              Dismiss
            </Button>
          ) : null}
        </div>
      )}

      <style>{`@keyframes studio-build-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};
